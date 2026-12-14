import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs"
import { ImageCollector, MAX_IMAGES, type Extraction } from "./extract-utils"

// Smaller images are usually bullets, rules or other decorations rather than pictures.
const MIN_SIDE = 16
// Fallback page renders at 2× (≈144 DPI).
const PAGE_SCALE = 2
const OBJECT_TIMEOUT = 10_000

/** Decoded image object as handed over by the PDF.js worker. */
interface PdfImageData {
  width: number
  height: number
  kind?: number
  data?: Uint8Array | Uint8ClampedArray
  bitmap?: ImageBitmap
}

const ImageKind = { GRAYSCALE_1BPP: 1, RGB_24BPP: 2, RGBA_32BPP: 3 }

// The legacy build polyfills recent JS features (e.g. Map.getOrInsertComputed) for older browsers.
export async function loadPdfjs() {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs
}

function getObject(page: PDFPageProxy, id: string): Promise<PdfImageData | null> {
  // Images shared across pages live in commonObjs, prefixed with "g_".
  const store = id.startsWith("g_") ? page.commonObjs : page.objs
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), OBJECT_TIMEOUT)
    store.get(id, (data: unknown) => {
      clearTimeout(timer)
      resolve(data as PdfImageData | null)
    })
  })
}

function toCanvas(img: PdfImageData): HTMLCanvasElement | null {
  const { width, height } = img
  if (!width || !height) return null
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")!

  if (img.bitmap) {
    ctx.drawImage(img.bitmap, 0, 0)
    return canvas
  }
  const src = img.data
  if (!src) return null
  const out = ctx.createImageData(width, height)
  const dest = out.data

  if (img.kind === ImageKind.RGBA_32BPP) {
    dest.set(src.subarray(0, dest.length))
  } else if (img.kind === ImageKind.RGB_24BPP) {
    for (let s = 0, d = 0; d < dest.length; s += 3, d += 4) {
      dest[d] = src[s]
      dest[d + 1] = src[s + 1]
      dest[d + 2] = src[s + 2]
      dest[d + 3] = 255
    }
  } else if (img.kind === ImageKind.GRAYSCALE_1BPP) {
    // One bit per pixel, rows padded to whole bytes; a set bit is white.
    const rowBytes = (width + 7) >> 3
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const white = (src[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1
        const d = (y * width + x) * 4
        dest[d] = dest[d + 1] = dest[d + 2] = white ? 255 : 0
        dest[d + 3] = 255
      }
    }
  } else {
    return null
  }
  ctx.putImageData(out, 0, 0)
  return canvas
}

function toPngFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(new File([b], name, { type: "image/png" })) : reject(new Error("Could not encode image"))), "image/png"),
  )
}
/**
 * Pulls every embedded raster image out of a PDF as PNG files. If the PDF has none
 * (text or vector only), renders each page instead so there's still something to convert.
 */
export async function extractPdfImages(file: File): Promise<Extraction> {
  const pdfjs = await loadPdfjs()
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  const base = file.name.replace(/\.pdf$/i, "") || "document"
  const collector = new ImageCollector()

  try {
    // The same image is often drawn many times (logos, page headers). Object ids repeat within a
    // page, and the collector drops identical content repeated across pages.
    const seenIds = new Set<string>()
    for (let p = 1; p <= doc.numPages && !collector.full; p++) {
      const page = await doc.getPage(p)
      const ops = await page.getOperatorList()
      let n = 0
      for (let i = 0; i < ops.fnArray.length && !collector.full; i++) {
        const fn = ops.fnArray[i]
        let img: PdfImageData | null = null
        if (fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintImageXObjectRepeat) {
          const id = ops.argsArray[i][0] as string
          if (seenIds.has(`${p}:${id}`)) continue
          seenIds.add(`${p}:${id}`)
          img = await getObject(page, id)
        } else if (fn === pdfjs.OPS.paintInlineImageXObject) {
          img = ops.argsArray[i][0] as PdfImageData
        } else {
          continue
        }
        if (!img || img.width < MIN_SIDE || img.height < MIN_SIDE) continue
        const canvas = toCanvas(img)
        if (!canvas) continue
        if (await collector.add(await toPngFile(canvas, `${base}-page${p}-image${n + 1}.png`))) n++
      }
      page.cleanup()
    }

    const { files } = collector
    if (files.length) return { files, source: "images", pageCount: doc.numPages, truncated: collector.full, skipped: 0 }

    for (let p = 1; p <= Math.min(doc.numPages, MAX_IMAGES); p++) {
      const page = await doc.getPage(p)
      const viewport = page.getViewport({ scale: PAGE_SCALE })
      const canvas = document.createElement("canvas")
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport, background: "#ffffff" }).promise
      files.push(await toPngFile(canvas, `${base}-page${p}.png`))
      page.cleanup()
    }
    return { files, source: "pages", pageCount: doc.numPages, truncated: doc.numPages > MAX_IMAGES, skipped: 0 }
  } finally {
    await task.destroy()
  }
}

export interface OpenedPdf {
  doc: PDFDocumentProxy
  close: () => Promise<void>
}

export async function openPdf(file: Blob): Promise<OpenedPdf> {
  const pdfjs = await loadPdfjs()
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const doc = await task.promise
    return { doc, close: () => task.destroy() }
  } catch (e) {
    await task.destroy()
    if (e instanceof Error && e.name === "PasswordException") throw new Error("This PDF is password-protected")
    throw new Error("This file isn't a readable PDF")
  }
}

/** Renders a page on a white background. Give either a scale (1 = 72 DPI) or the longest side in pixels. */
export async function renderPage(doc: PDFDocumentProxy, pageNumber: number, size: { scale: number } | { maxSide: number }): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber)
  try {
    const base = page.getViewport({ scale: 1 })
    const scale = "scale" in size ? size.scale : size.maxSide / Math.max(base.width, base.height)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.ceil(viewport.width))
    canvas.height = Math.max(1, Math.ceil(viewport.height))
    await page.render({ canvas, viewport, background: "#ffffff" }).promise
    return canvas
  } finally {
    page.cleanup()
  }
}

/** Renders the given pages (1-based) to PNG files at the given DPI. */
export async function renderPdfPages(file: File, pages: number[] | "all", dpi: number, onProgress?: (done: number, total: number) => void): Promise<File[]> {
  const { doc, close } = await openPdf(file)
  const base = file.name.replace(/\.pdf$/i, "") || "document"
  try {
    const list = pages === "all" ? Array.from({ length: doc.numPages }, (_, i) => i + 1) : pages
    const files: File[] = []
    for (const [i, p] of list.entries()) {
      onProgress?.(i, list.length)
      const canvas = await renderPage(doc, p, { scale: dpi / 72 })
      files.push(await toPngFile(canvas, `${base}-page${p}.png`))
      canvas.width = canvas.height = 0
    }
    onProgress?.(list.length, list.length)
    return files
  } finally {
    await close()
  }
}
