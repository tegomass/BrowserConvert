import { FORMATS, type FormatId } from "./formats"

export interface ConvertOptions {
  /** 0–1, used by lossy encoders. */
  quality: number
  /** 1 = original size. */
  scale: number
  /** Fill color for formats without transparency (JPG, BMP). */
  background: string
  /** Square sizes embedded in an ICO file. */
  icoSizes: number[]
  /** Optional size limit; empty means no limit. */
  maxSize: number | null
  maxSizeUnit: SizeUnit
  /** "trace" converts to real vector paths; "embed" wraps the exact pixels in an SVG. */
  svgMode: SvgMode
  /** Palette size when tracing: fewer colors = simpler, smaller SVG. */
  svgColors: number
}

export type SizeUnit = "KB" | "MB"
export type SvgMode = "trace" | "embed"

export const SVG_COLORS = [2, 4, 8, 16, 32, 64]

export function maxBytes(options: ConvertOptions) {
  if (!options.maxSize || options.maxSize <= 0) return null
  return options.maxSize * (options.maxSizeUnit === "MB" ? 1024 * 1024 : 1024)
}

export const DEFAULT_OPTIONS: ConvertOptions = {
  quality: 0.9,
  scale: 1,
  background: "#ffffff",
  icoSizes: [16, 32, 48, 256],
  maxSize: null,
  maxSizeUnit: "KB",
  svgMode: "trace",
  svgColors: 16,
}

export const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]

export interface ConvertResult {
  blob: Blob
  width: number
  height: number
  /** Quality actually used, set when it was lowered to meet the size limit. */
  quality?: number
  /** The size limit could not be met even at the smallest settings tried. */
  overLimit?: boolean
}

// ---------- decoding ----------

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: false })
  if (!ctx) throw new Error("Canvas is not available in this browser")
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = "high"
  return ctx
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("This image could not be decoded by your browser"))
    }
    img.src = url
  })
}

function drawToCanvas(source: CanvasImageSource, width: number, height: number) {
  const canvas = createCanvas(width, height)
  context(canvas).drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function decodeTiff(blob: Blob) {
  const UTIF = await import("utif2")
  const buffer = await blob.arrayBuffer()
  const [ifd] = UTIF.decode(buffer)
  if (!ifd) throw new Error("No image found in TIFF file")
  UTIF.decodeImage(buffer, ifd)
  const rgba = UTIF.toRGBA8(ifd)
  const canvas = createCanvas(ifd.width, ifd.height)
  context(canvas).putImageData(new ImageData(new Uint8ClampedArray(rgba), ifd.width, ifd.height), 0, 0)
  return canvas
}

async function decodeHeic(blob: Blob) {
  const { default: heic2any } = await import("heic2any")
  const out = await heic2any({ blob, toType: "image/png" })
  return decodeGeneric(Array.isArray(out) ? out[0] : out)
}

async function decodeSvg(blob: Blob) {
  const img = await loadImageElement(new Blob([await blob.arrayBuffer()], { type: "image/svg+xml" }))
  // SVGs without intrinsic dimensions report 0, give them a sensible raster size.
  const width = img.naturalWidth || 1024
  const height = img.naturalHeight || 1024
  return drawToCanvas(img, width, height)
}

async function decodeGeneric(blob: Blob) {
  try {
    const bitmap = await createImageBitmap(blob)
    const canvas = drawToCanvas(bitmap, bitmap.width, bitmap.height)
    bitmap.close()
    return canvas
  } catch {
    const img = await loadImageElement(blob)
    return drawToCanvas(img, img.naturalWidth, img.naturalHeight)
  }
}

/** Decodes any supported input into a canvas holding the full-resolution pixels. */
export function decode(blob: Blob, format: FormatId | null): Promise<HTMLCanvasElement> {
  switch (format) {
    case "tiff":
      return decodeTiff(blob)
    case "heic":
      return decodeHeic(blob)
    case "svg":
      return decodeSvg(blob)
    default:
      return decodeGeneric(blob)
  }
}

// ---------- encoding ----------

/** Halves repeatedly before the final draw so large downscales stay sharp instead of aliasing. */
function resize(source: HTMLCanvasElement, width: number, height: number) {
  let current = source
  while (current.width / 2 > width && current.height / 2 > height) {
    current = drawToCanvas(current, current.width / 2, current.height / 2)
  }
  return drawToCanvas(current, width, height)
}

function flatten(source: HTMLCanvasElement, background: string) {
  const canvas = createCanvas(source.width, source.height)
  const ctx = context(canvas)
  ctx.fillStyle = background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0)
  return canvas
}

function toBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(`Could not encode ${mime}`))), mime, quality)
  })
}

function rgba(canvas: HTMLCanvasElement) {
  return context(canvas).getImageData(0, 0, canvas.width, canvas.height).data
}

function encodeBmp(canvas: HTMLCanvasElement) {
  const { width, height } = canvas
  const pixels = rgba(canvas)
  const rowSize = Math.ceil((width * 3) / 4) * 4
  const imageSize = rowSize * height
  const buffer = new ArrayBuffer(54 + imageSize)
  const view = new DataView(buffer)

  view.setUint16(0, 0x4d42, true) // "BM"
  view.setUint32(2, buffer.byteLength, true)
  view.setUint32(10, 54, true)
  view.setUint32(14, 40, true)
  view.setInt32(18, width, true)
  view.setInt32(22, height, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, 24, true)
  view.setUint32(34, imageSize, true)
  view.setInt32(38, 2835, true) // 72 DPI
  view.setInt32(42, 2835, true)

  const out = new Uint8Array(buffer)
  for (let y = 0; y < height; y++) {
    // BMP rows are stored bottom-up in BGR order.
    let o = 54 + (height - 1 - y) * rowSize
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      out[o++] = pixels[i + 2]
      out[o++] = pixels[i + 1]
      out[o++] = pixels[i]
    }
  }
  return new Blob([buffer], { type: "image/bmp" })
}

async function encodeIco(canvas: HTMLCanvasElement, sizes: number[]) {
  const unique = [...new Set(sizes)].filter((s) => s > 0 && s <= 256).sort((a, b) => a - b)
  if (!unique.length) unique.push(32)

  const images = await Promise.all(
    unique.map(async (size) => {
      // Fit the image into a transparent square, preserving its aspect ratio.
      const ratio = Math.min(size / canvas.width, size / canvas.height)
      const w = Math.max(1, Math.round(canvas.width * ratio))
      const h = Math.max(1, Math.round(canvas.height * ratio))
      const square = createCanvas(size, size)
      context(square).drawImage(resize(canvas, w, h), (size - w) / 2, (size - h) / 2)
      return { size, data: new Uint8Array(await (await toBlob(square, "image/png")).arrayBuffer()) }
    }),
  )

  const headerSize = 6 + images.length * 16
  const total = headerSize + images.reduce((n, img) => n + img.data.length, 0)
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint16(2, 1, true) // type: icon
  view.setUint16(4, images.length, true)

  let offset = headerSize
  images.forEach((img, i) => {
    const entry = 6 + i * 16
    view.setUint8(entry, img.size >= 256 ? 0 : img.size) // 0 means 256
    view.setUint8(entry + 1, img.size >= 256 ? 0 : img.size)
    view.setUint16(entry + 4, 1, true) // color planes
    view.setUint16(entry + 6, 32, true) // bits per pixel
    view.setUint32(entry + 8, img.data.length, true)
    view.setUint32(entry + 12, offset, true)
    out.set(img.data, offset)
    offset += img.data.length
  })
  return new Blob([out], { type: "image/x-icon" })
}

async function encodeGif(canvas: HTMLCanvasElement) {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc")
  const data = rgba(canvas)
  const palette = quantize(data, 256, { format: "rgba4444", oneBitAlpha: true })
  const index = applyPalette(data, palette, "rgba4444")
  const transparentIndex = palette.findIndex((c) => c[3] === 0)
  const gif = GIFEncoder()
  gif.writeFrame(index, canvas.width, canvas.height, {
    palette,
    transparent: transparentIndex >= 0,
    transparentIndex: Math.max(0, transparentIndex),
  })
  gif.finish()
  return new Blob([gif.bytes()], { type: "image/gif" })
}

// Tracing time and path count grow with area, so trace a downscaled copy and scale the paths back up.
const TRACE_MAX_SIDE = 1200

let tracer: Worker | null = null
let traceId = 0
const traceJobs = new Map<number, { resolve: (svg: string) => void; reject: (e: Error) => void }>()

function getTracer() {
  if (!tracer) {
    tracer = new Worker(new URL("./trace.worker.ts", import.meta.url), { type: "module" })
    tracer.onmessage = (e: MessageEvent<{ id: number; svg?: string; error?: string }>) => {
      const job = traceJobs.get(e.data.id)
      traceJobs.delete(e.data.id)
      if (e.data.svg !== undefined) job?.resolve(e.data.svg)
      else job?.reject(new Error(e.data.error ?? "Tracing failed"))
    }
  }
  return tracer
}

function trace(canvas: HTMLCanvasElement, colors: number): Promise<string> {
  const ratio = Math.min(1, TRACE_MAX_SIDE / Math.max(canvas.width, canvas.height))
  const small = ratio < 1 ? resize(canvas, Math.round(canvas.width * ratio), Math.round(canvas.height * ratio)) : canvas
  const image = context(small).getImageData(0, 0, small.width, small.height)
  const id = traceId++
  return new Promise((resolve, reject) => {
    traceJobs.set(id, { resolve, reject })
    getTracer().postMessage({ id, image, options: { numberofcolors: colors, scale: canvas.width / small.width, roundcoords: 1 } })
  })
}

function hasTransparency(canvas: HTMLCanvasElement) {
  const data = rgba(canvas)
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
  return false
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function encodeSvg(canvas: HTMLCanvasElement, options: ConvertOptions) {
  const { width: w, height: h } = canvas
  let svg: string
  if (options.svgMode === "embed") {
    // Embedding a photo as PNG can be 20× larger than JPEG, so use PNG only when it's needed
    // for transparency or actually comes out smaller (flat graphics).
    let inner = await toBlob(canvas, "image/png")
    if (!hasTransparency(canvas)) {
      const jpeg = await toBlob(canvas, "image/jpeg", options.quality)
      if (jpeg.size < inner.size) inner = jpeg
    }
    const href = await blobToDataUrl(inner)
    svg =
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<image width="${w}" height="${h}" xlink:href="${href}"/></svg>`
  } else {
    // ImageTracer emits fixed width/height only; add a viewBox so the SVG scales cleanly.
    svg = (await trace(canvas, options.svgColors))
      .replace(/^<svg width="([\d.]+)" height="([\d.]+)" /, `<svg width="${w}" height="${h}" viewBox="0 0 $1 $2" `)
      .replace(/ desc="Created with imagetracer\.js[^"]*"/, "")
  }
  return new Blob([svg], { type: "image/svg+xml" })
}

async function encodeTiff(canvas: HTMLCanvasElement) {
  const UTIF = await import("utif2")
  const buffer = UTIF.encodeImage(new Uint8Array(rgba(canvas).buffer), canvas.width, canvas.height)
  return new Blob([buffer], { type: "image/tiff" })
}

export async function encode(source: HTMLCanvasElement, format: FormatId, options: ConvertOptions): Promise<ConvertResult> {
  const info = FORMATS[format]
  let canvas = source
  if (format !== "ico" && options.scale !== 1) {
    canvas = resize(source, Math.max(1, Math.round(source.width * options.scale)), Math.max(1, Math.round(source.height * options.scale)))
  }
  if (!info.alpha) canvas = flatten(canvas, options.background)

  let blob: Blob
  switch (format) {
    case "bmp":
      blob = encodeBmp(canvas)
      break
    case "ico":
      blob = await encodeIco(canvas, options.icoSizes)
      break
    case "gif":
      blob = await encodeGif(canvas)
      break
    case "tiff":
      blob = await encodeTiff(canvas)
      break
    case "svg":
      blob = await encodeSvg(canvas, options)
      break
    default:
      blob = await toBlob(canvas, info.mime, info.lossy ? options.quality : undefined)
      if (blob.type !== info.mime) throw new Error(`Your browser cannot encode ${info.label}`)
  }

  const size = format === "ico" ? Math.max(...options.icoSizes, 0) || 32 : 0
  return { blob, width: size || canvas.width, height: size || canvas.height }
}

const MIN_QUALITY = 0.1
// Once we have to shrink the image anyway, don't also crush it with a very low quality.
const RESIZE_QUALITY = 0.6
const MIN_SIDE = 16

/** Encodes, then lowers quality and/or dimensions until the result fits the size limit. */
export async function convert(source: HTMLCanvasElement, format: FormatId, options: ConvertOptions): Promise<ConvertResult> {
  const first = await encode(source, format, options)
  const target = maxBytes(options)
  // ICO sizes are chosen explicitly, and traced SVG size depends on shapes rather than quality.
  if (!target || format === "ico" || format === "svg" || first.blob.size <= target) return first

  const lossy = FORMATS[format].lossy
  if (lossy) {
    let lo = MIN_QUALITY
    let hi = options.quality
    const floor = await encode(source, format, { ...options, quality: lo })
    if (floor.blob.size <= target) {
      // Binary search for the highest quality that still fits.
      let best: ConvertResult = { ...floor, quality: lo }
      for (let i = 0; i < 6; i++) {
        const quality = (lo + hi) / 2
        const r = await encode(source, format, { ...options, quality })
        if (r.blob.size <= target) {
          best = { ...r, quality }
          lo = quality
        } else {
          hi = quality
        }
      }
      return best
    }
  }

  // Quality alone isn't enough (or the format is lossless): shrink the dimensions.
  // File size grows roughly with pixel count, so scale each side by sqrt(target / size).
  const quality = Math.min(options.quality, RESIZE_QUALITY)
  const minScale = MIN_SIDE / Math.min(source.width, source.height)
  const at = async (scale: number) => ({ scale, result: await encode(source, format, { ...options, scale, quality }) })
  const tag = (r: ConvertResult, overLimit = false): ConvertResult => ({ ...r, quality: lossy ? quality : undefined, overLimit })

  let big = lossy ? await at(options.scale) : { scale: options.scale, result: first }
  let fit: Awaited<ReturnType<typeof at>> | null = big.result.blob.size <= target ? big : null
  for (let i = 0; i < 8 && !fit && big.scale > minScale; i++) {
    const next = await at(Math.max(minScale, big.scale * Math.sqrt(target / big.result.blob.size) * 0.95))
    if (next.result.blob.size <= target) fit = next
    else big = next
  }
  if (!fit) return tag(big.result, true)

  // Size isn't exactly proportional to pixel count, so the jump above can undershoot a lot.
  // Bisect back up towards the largest dimensions that still fit.
  for (let i = 0; i < 6 && fit.result.blob.size < target * 0.9 && fit !== big; i++) {
    const mid = await at(Math.sqrt(fit.scale * big.scale))
    if (mid.result.blob.size <= target) fit = mid
    else big = mid
  }
  return tag(fit.result)
}
