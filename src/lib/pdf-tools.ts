import {
  AcroTextFlags,
  decodePDFRawStream,
  degrees,
  PDFArray,
  PDFBool,
  PDFCheckBox,
  PDFContext,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFInvalidObject,
  PDFName,
  PDFNumber,
  PDFObjectParser,
  PDFOptionList,
  PDFRadioGroup,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  PDFTextField,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFObject,
  type PDFPage,
} from "pdf-lib"
import { parseRanges } from "./page-ranges"
import { withoutPhotoMetadata } from "./photo-metadata"
import { readXmp, updateXmp } from "./xmp"

// Everything here uses pdf-lib, so this module is loaded only when a PDF tool is used.

export interface OutputFile {
  name: string
  blob: Blob
}

export const baseName = (name: string) => name.replace(/\.pdf$/i, "") || "document"

const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" })

/** The references written in an object pdf-lib couldn't parse, so what it points to is kept. */
function refsIn(o: PDFInvalidObject) {
  const bytes = new Uint8Array(o.sizeInBytes())
  o.copyBytesInto(bytes, 0)
  return [...new TextDecoder("latin1").decode(bytes).matchAll(/(\d+)\s+(\d+)\s+R\b/g)].map((m) => PDFRef.of(Number(m[1]), Number(m[2])))
}

/** Everything the document uses, starting from the given objects. `onDict` can remove entries before they are followed. */
function usedRefs(context: PDFContext, from: (PDFObject | undefined)[], onDict?: (dict: PDFDict) => void) {
  const used = new Set<PDFRef>()
  const queue = [...from]
  while (queue.length) {
    const obj = queue.pop()
    if (obj instanceof PDFRef) {
      if (used.has(obj)) continue
      used.add(obj)
      queue.push(context.lookup(obj))
    } else if (obj instanceof PDFArray) {
      for (const item of obj.asArray()) queue.push(item)
    } else if (obj instanceof PDFInvalidObject) {
      for (const ref of refsIn(obj)) queue.push(ref)
    } else if (obj instanceof PDFDict || obj instanceof PDFStream) {
      const dict = obj instanceof PDFStream ? obj.dict : obj
      onDict?.(dict)
      for (const [, value] of dict.entries()) queue.push(value)
    }
  }
  return used
}

/**
 * Drops what the document doesn't use. pdf-lib writes back every object it read or replaced, so without this
 * the values of earlier saves, and those an edit has just replaced, would still be in the file.
 * The same goes for the formatted copy of a form value, which pdf-lib leaves behind when the value changes.
 */
function dropUnused({ context }: PDFDocument) {
  const { Root, Info, ID } = context.trailerInfo
  const used = usedRefs(context, [Root, Info, ID], (dict) => {
    if (hasOldFormattedText(dict)) dict.delete(name("RV"))
  })
  for (const [ref] of context.enumerateIndirectObjects()) if (!used.has(ref)) context.delete(ref)
}

async function save(doc: PDFDocument) {
  await doc.flush() // Adds new fonts and images to the document, so they count as used.
  dropUnused(doc)
  return pdfBlob(await doc.save({ useObjectStreams: true }))
}

/** The trailer that the end of the file points to: it says where the properties and the ID are, and if the file is encrypted. */
function mainTrailer(bytes: Uint8Array) {
  const text = (from: number, to?: number) => new TextDecoder("latin1").decode(bytes.subarray(from, to))
  const start = [...text(Math.max(0, bytes.length - 2048)).matchAll(/startxref\s+(\d+)/g)].at(-1)
  if (!start) return
  let at = Number(start[1])
  const index = text(at, at + 40)
  const stream = /^\s*\d+\s+\d+\s+obj/.exec(index)
  if (stream) at += stream[0].length
  else if (/^\s*xref/.test(index)) {
    const word = [...new TextEncoder().encode("trailer")]
    while (at < bytes.length && !word.every((c, i) => bytes[at + i] === c)) at++
    at += word.length
  } else return
  try {
    const trailer = PDFObjectParser.forBytes(bytes.subarray(at), PDFContext.create()).parseObject()
    return trailer instanceof PDFStream ? trailer.dict : trailer instanceof PDFDict ? trailer : undefined
  } catch {
    return // Damaged: go on with what pdf-lib found.
  }
}

/**
 * Some files have a second index of their objects, for older PDF readers or to show the first page sooner.
 * pdf-lib then forgets the trailer it had read, and saving would lose the document's properties.
 */
function restoreTrailer({ context: { trailerInfo } }: PDFDocument, trailer: PDFDict | undefined) {
  trailerInfo.Info ??= trailer?.get(name("Info"))
  trailerInfo.ID ??= trailer?.get(name("ID"))
}

// Many of these files open without a password and only restrict changes, so the message doesn't mention one.
const PROTECTED = "This PDF is protected, so it can't be edited here"

export async function loadPdf(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const trailer = mainTrailer(bytes)
  // Checked before loading: pdf-lib can fail on encrypted content before it notices the encryption.
  if (trailer?.has(name("Encrypt"))) throw new Error(PROTECTED)
  let doc: PDFDocument
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true })
  } catch {
    throw new Error("This file isn't a readable PDF")
  }
  if (doc.isEncrypted) throw new Error(PROTECTED)
  restoreTrailer(doc, trailer)
  return doc
}

export async function pageCount(file: Blob) {
  return (await loadPdf(file)).getPageCount()
}

// ---------- assembling pages (merge, split, organize) ----------

export interface PageRef {
  /** Index into the list of source files. */
  source: number
  /** 0-based page index in that file. */
  index: number
  /** Extra clockwise rotation in degrees (0, 90, 180, 270). */
  rotation: number
}

/** Builds a new PDF from pages of one or more source PDFs, in the given order. */
export async function assemble(sources: Blob[], pages: PageRef[]): Promise<Blob> {
  const out = await PDFDocument.create()
  const loaded = new Map<number, PDFDocument>()
  for (const ref of pages) {
    let src = loaded.get(ref.source)
    if (!src) {
      src = await loadPdf(sources[ref.source])
      loaded.set(ref.source, src)
    }
    const [page] = await out.copyPages(src, [ref.index])
    if (ref.rotation) page.setRotation(degrees((page.getRotation().angle + ref.rotation) % 360))
    out.addPage(page)
  }
  return save(out)
}

export async function merge(files: Blob[]): Promise<Blob> {
  const pages: PageRef[] = []
  for (const [source, file] of files.entries()) {
    const count = await pageCount(file)
    for (let index = 0; index < count; index++) pages.push({ source, index, rotation: 0 })
  }
  return assemble(files, pages)
}

export type SplitMode = "extract" | "ranges" | "every"

export async function split(file: File, mode: SplitMode, rangeText: string): Promise<OutputFile[]> {
  const total = await pageCount(file)
  const base = baseName(file.name)
  const toRefs = (indexes: number[]) => indexes.map((index): PageRef => ({ source: 0, index, rotation: 0 }))
  const label = (g: number[]) => (g.length === 1 ? `${g[0] + 1}` : `${g[0] + 1}-${g[g.length - 1] + 1}`)

  if (mode === "every") {
    const out: OutputFile[] = []
    for (let i = 0; i < total; i++) out.push({ name: `${base}-page${i + 1}.pdf`, blob: await assemble([file], toRefs([i])) })
    return out
  }
  const groups = parseRanges(rangeText, total)
  if (mode === "extract") {
    return [{ name: `${base}-pages-${groups.map(label).join("_")}.pdf`, blob: await assemble([file], toRefs(groups.flat())) }]
  }
  const out: OutputFile[] = []
  for (const g of groups) out.push({ name: `${base}-pages-${label(g)}.pdf`, blob: await assemble([file], toRefs(g)) })
  return out
}

// ---------- images to PDF ----------

export type PageSize = "fit" | "a4" | "letter"
export type Orientation = "auto" | "portrait" | "landscape"

export interface ImagesToPdfOptions {
  pageSize: PageSize
  orientation: Orientation
  /** Margin in points (1/72 inch). */
  margin: number
  /** JPEG quality, 0–1. Images with transparency are embedded as PNG instead. */
  quality: number
}

const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const
// Images keep their on-screen size on "fit" pages: 96 px per inch, 72 pt per inch.
const PX_TO_PT = 72 / 96

function hasTransparency(canvas: HTMLCanvasElement) {
  const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
  return false
}

function canvasBytes(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      async (b) => (b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error("Could not encode image"))),
      type,
      quality,
    ),
  )
}

export async function imagesToPdf(canvases: HTMLCanvasElement[], opts: ImagesToPdfOptions): Promise<Blob> {
  const doc = await PDFDocument.create()
  for (const canvas of canvases) {
    const image = hasTransparency(canvas)
      ? await doc.embedPng(await canvasBytes(canvas, "image/png"))
      : await doc.embedJpg(await canvasBytes(canvas, "image/jpeg", opts.quality))
    const imgW = canvas.width * PX_TO_PT
    const imgH = canvas.height * PX_TO_PT

    let pageW: number
    let pageH: number
    if (opts.pageSize === "fit") {
      pageW = imgW + opts.margin * 2
      pageH = imgH + opts.margin * 2
    } else {
      const [w, h] = PAGE_SIZES[opts.pageSize]
      const landscape = opts.orientation === "landscape" || (opts.orientation === "auto" && canvas.width > canvas.height)
      ;[pageW, pageH] = landscape ? [h, w] : [w, h]
    }
    const boxW = Math.max(1, pageW - opts.margin * 2)
    const boxH = Math.max(1, pageH - opts.margin * 2)
    const scale = opts.pageSize === "fit" ? 1 : Math.min(boxW / imgW, boxH / imgH)
    const w = imgW * scale
    const h = imgH * scale
    const page = doc.addPage([pageW, pageH])
    page.drawImage(image, { x: (pageW - w) / 2, y: (pageH - h) / 2, width: w, height: h })
  }
  return save(doc)
}

// ---------- watermark & page numbers ----------

export type NumberPosition = "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left"

export interface StampOptions {
  watermark?: { text: string; size: number; opacity: number; color: string; diagonal: boolean }
  pageNumbers?: { format: string; position: NumberPosition; size: number; start: number; color: string }
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

/**
 * Draws text so that it reads upright on screen, even on pages with a /Rotate entry.
 * (vx, vy) is the text origin measured from the bottom-left of the page as displayed;
 * angle is the extra counter-clockwise rotation in degrees.
 */
function drawUpright(page: PDFPage, text: string, vx: number, vy: number, angle: number, opts: { font: PDFFont; size: number; color: ReturnType<typeof rgb>; opacity?: number }) {
  const r = ((page.getRotation().angle % 360) + 360) % 360
  const { x: x0, y: y0, width: w, height: h } = page.getMediaBox()
  let ux: number
  let uy: number
  if (r === 90) [ux, uy] = [w - vy, vx]
  else if (r === 180) [ux, uy] = [w - vx, h - vy]
  else if (r === 270) [ux, uy] = [vy, h - vx]
  else [ux, uy] = [vx, vy]
  page.drawText(text, { x: x0 + ux, y: y0 + uy, rotate: degrees(r + angle), ...opts })
}

function visualSize(page: PDFPage) {
  const { width, height } = page.getMediaBox()
  return page.getRotation().angle % 180 === 0 ? { width, height } : { width: height, height: width }
}

export async function stamp(file: File, opts: StampOptions): Promise<Blob> {
  const doc = await loadPdf(file)
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const pages = doc.getPages()

  try {
    pages.forEach((page, i) => {
      const { width, height } = visualSize(page)

      const wm = opts.watermark
      if (wm?.text.trim()) {
        const angle = wm.diagonal ? Math.atan2(height, width) : 0
        const textW = bold.widthOfTextAtSize(wm.text, wm.size)
        const capH = bold.heightAtSize(wm.size, { descender: false })
        // Start point so that the text's center lands on the page center.
        const vx = width / 2 - (Math.cos(angle) * textW) / 2 + (Math.sin(angle) * capH) / 2
        const vy = height / 2 - (Math.sin(angle) * textW) / 2 - (Math.cos(angle) * capH) / 2
        drawUpright(page, wm.text, vx, vy, (angle * 180) / Math.PI, { font: bold, size: wm.size, color: hexToRgb(wm.color), opacity: wm.opacity })
      }

      const pn = opts.pageNumbers
      if (pn) {
        const text = pn.format.replace(/\{n\}/g, String(pn.start + i)).replace(/\{total\}/g, String(pn.start + pages.length - 1))
        const textW = font.widthOfTextAtSize(text, pn.size)
        const margin = Math.max(18, pn.size * 1.5)
        const [vert, horiz] = pn.position.split("-")
        const vx = horiz === "left" ? margin : horiz === "right" ? width - margin - textW : (width - textW) / 2
        const vy = vert === "top" ? height - margin - pn.size : margin
        drawUpright(page, text, vx, vy, 0, { font, size: pn.size, color: hexToRgb(pn.color) })
      }
    })
  } catch (e) {
    // Standard PDF fonts only cover Latin characters (WinAnsi encoding).
    if (e instanceof Error && /cannot encode/i.test(e.message)) throw new Error("Only Latin characters are supported in stamped text")
    throw e
  }
  return save(doc)
}

// ---------- metadata ----------

export interface Metadata {
  title: string
  author: string
  subject: string
  keywords: string
  creator: string
  producer: string
}

/** The document's own XMP block, with its content decoded (undefined when it's damaged). */
function documentXmp({ catalog }: PDFDocument) {
  const ref = catalog.get(name("Metadata"))
  const stream = catalog.lookup(name("Metadata"))
  if (!(ref instanceof PDFRef) || !(stream instanceof PDFRawStream) || !isXmp(stream)) return null
  let bytes: Uint8Array | undefined
  try {
    bytes = decodePDFRawStream(stream).decode()
  } catch {
    // Damaged data.
  }
  return { ref, dict: stream.dict, bytes }
}

export async function readMetadata(file: File): Promise<Metadata> {
  const doc = await loadPdf(file)
  // Some PDFs have a value only in the XMP. Show it, or saving would erase it unseen.
  const bytes = documentXmp(doc)?.bytes
  const xmp = bytes ? readXmp(bytes) : {}
  return {
    title: doc.getTitle() || xmp.title || "",
    author: doc.getAuthor() || xmp.author || "",
    subject: doc.getSubject() || xmp.subject || "",
    keywords: doc.getKeywords() || xmp.keywords || "",
    creator: doc.getCreator() || xmp.creator || "",
    producer: doc.getProducer() || xmp.producer || "",
  }
}

export async function writeMetadata(file: File, meta: Metadata): Promise<Blob> {
  const doc = await loadPdf(file)
  doc.setTitle(meta.title)
  doc.setAuthor(meta.author)
  doc.setSubject(meta.subject)
  // pdf-lib joins a keyword list with spaces; keep the user's commas instead.
  const keywords = meta.keywords.split(/[,;]/).map((k) => k.trim()).filter(Boolean)
  doc.setKeywords(keywords.length ? [keywords.join(", ")] : [])
  doc.setCreator(meta.creator)
  doc.setProducer(meta.producer)
  const now = new Date()
  doc.setModificationDate(now)

  const xmp = documentXmp(doc)
  if (xmp) {
    const { context } = doc
    const bytes = xmp.bytes && updateXmp(xmp.bytes, { ...meta, keywords: keywords.join(", ") }, now)
    if (bytes) {
      // Stored uncompressed, so other apps can read it without opening the PDF.
      const dict = xmp.dict.clone(context)
      dict.delete(name("Filter"))
      dict.delete(name("DecodeParms"))
      context.assign(xmp.ref, PDFRawStream.of(dict, bytes))
    } else {
      // A broken block can't be updated, and leaving it would keep the old values in the file.
      doc.catalog.delete(name("Metadata"))
    }
  }
  return save(doc)
}

// ---------- delete metadata ----------

export interface FoundMetadata {
  /** Document properties under their PDF names (Title, ModDate, custom ones…), with readable values. */
  properties: { name: string; value: string }[]
  /** XMP blocks attached to the document, its pages or its images. */
  xmp: number
  /** Photos with EXIF, GPS or other details in the image file itself. */
  photos: number
  /** Places where an editing app stored its own private data. */
  appData: number
  /** Properties and XMP blocks of earlier saves, still in the file although nothing uses them. */
  leftovers: number
  /** Replaced form values, old page content and the like, still in the file although nothing uses them. */
  oldContent: number
  /** Identifier shared by all versions of the document, in hexadecimal. */
  id?: string
}

const isText = (o: unknown) => o instanceof PDFString || o instanceof PDFHexString

function propertyText(value: PDFObject | undefined) {
  if (value instanceof PDFName) return value.decodeText()
  if (!(value instanceof PDFString || value instanceof PDFHexString)) return value?.toString() ?? ""
  const text = value.decodeText()
  if (/^D:\d{4}/.test(text)) {
    try {
      const date = value.decodeDate()
      if (!Number.isNaN(date.getTime())) return date.toLocaleString()
    } catch {
      // Not a valid date after all: show it as written.
    }
  }
  return text
}

const isXmp = (o: PDFObject | undefined): o is PDFStream =>
  o instanceof PDFStream && (o.dict.lookup(PDFName.of("Type")) === PDFName.of("Metadata") || o.dict.lookup(PDFName.of("Subtype")) === PDFName.of("XML"))

const isProperties = (o: PDFObject) =>
  o instanceof PDFDict && !o.has(PDFName.of("Type")) && ["Author", "Creator", "Producer", "CreationDate", "ModDate"].some((key) => isText(o.lookup(PDFName.of(key))))

/** Whether an unused object can hold something the user wrote or added, unlike settings or the index of a "fast web view" file. */
function holdsContent(o: PDFObject) {
  if (o instanceof PDFStream) return o.dict.has(name("Type")) || !(o.dict.lookup(name("S")) instanceof PDFNumber)
  if (o instanceof PDFDict) return o.has(name("V")) || o.has(name("Contents"))
  return isText(o) || o instanceof PDFInvalidObject
}

/** Whether a form field has a formatted copy of its text that is out of use: it only counts in fields marked as rich text. */
function hasOldFormattedText(field: PDFDict) {
  const copy = field.lookup(name("RV"))
  if (!field.has(name("T")) || !(isText(copy) || copy instanceof PDFStream)) return false
  const seen = new Set<PDFObject>()
  for (let at: PDFObject | undefined = field; at instanceof PDFDict && !seen.has(at); at = at.lookup(name("Parent"))) {
    seen.add(at)
    const flags = at.lookup(name("Ff"))
    if (flags instanceof PDFNumber) return !(flags.asNumber() & AcroTextFlags.RichText)
  }
  return true
}

/** A photo stream without the metadata of its image file, or null when there is nothing to remove. */
function cleanPhoto(stream: PDFRawStream): PDFRawStream | null {
  const encodings = filters(stream.dict)
  const format = encodings.at(-1)
  if (format !== "DCTDecode" && format !== "JPXDecode") return null
  if (encodings.length === 1) {
    const bytes = withoutPhotoMetadata(stream.contents)
    return bytes && PDFRawStream.of(stream.dict, bytes)
  }

  // The image file is itself compressed or encoded: unwrap it and store it directly.
  const { context } = stream.dict
  const parms = stream.dict.lookup(name("DecodeParms"))
  const parmsAt = (i: number) => (parms instanceof PDFArray ? parms.lookup(i) : undefined)
  const wrapper = context.obj({ Filter: encodings.slice(0, -1), DecodeParms: encodings.slice(0, -1).map((_, i) => parmsAt(i) ?? null) })
  let file: Uint8Array
  try {
    file = decodePDFRawStream(PDFRawStream.of(wrapper, stream.contents)).decode()
  } catch {
    return null // Damaged data: leave the stream as it is.
  }
  const bytes = withoutPhotoMetadata(file)
  if (!bytes) return null
  const dict = stream.dict.clone(context)
  dict.set(name("Filter"), name(format))
  dict.delete(name("DecodeParms"))
  const own = parmsAt(encodings.length - 1)
  if (own instanceof PDFDict) dict.set(name("DecodeParms"), own)
  return PDFRawStream.of(dict, bytes)
}

/**
 * Removes the metadata from a loaded PDF and returns what was there. What earlier saves left behind
 * is only counted here: saving drops it.
 */
function stripMetadata({ context }: PDFDocument): FoundMetadata {
  const { trailerInfo } = context
  const found: FoundMetadata = { properties: [], xmp: 0, photos: 0, appData: 0, leftovers: 0, oldContent: 0 }

  // Counted first: what is removed below becomes unused too.
  const inUse = usedRefs(context, [trailerInfo.Root, trailerInfo.Info, trailerInfo.ID])
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (inUse.has(ref)) continue
    if (isXmp(obj) || isProperties(obj)) found.leftovers++
    else if (holdsContent(obj)) found.oldContent++
  }

  const info = context.lookup(trailerInfo.Info)
  if (info instanceof PDFDict) {
    for (const [key, value] of info.entries()) {
      const text = propertyText(context.lookup(value))
      if (text) found.properties.push({ name: key.decodeText(), value: text })
    }
  }
  const ids = context.lookup(trailerInfo.ID)
  const id = ids instanceof PDFArray && ids.size() ? ids.lookup(0) : undefined
  if (id instanceof PDFString || id instanceof PDFHexString) found.id = [...id.asBytes()].map((b) => b.toString(16).padStart(2, "0")).join("")
  trailerInfo.Info = undefined
  trailerInfo.ID = undefined

  const xmp = new Set<PDFObject>()
  const used = usedRefs(context, [trailerInfo.Root], (dict) => {
    const block = dict.lookup(PDFName.of("Metadata"))
    if (isXmp(block)) {
      xmp.add(block)
      dict.delete(PDFName.of("Metadata"))
    }
    if (dict.lookup(PDFName.of("PieceInfo")) instanceof PDFDict) {
      found.appData++
      dict.delete(PDFName.of("PieceInfo"))
    }
    // Only text here is a date; the name could also belong to a resource.
    if (isText(dict.lookup(PDFName.of("LastModified")))) dict.delete(PDFName.of("LastModified"))
    if (hasOldFormattedText(dict)) found.oldContent++
  })
  found.xmp = xmp.size

  for (const ref of used) {
    const stream = context.lookup(ref)
    const cleaned = stream instanceof PDFRawStream && cleanPhoto(stream)
    if (!cleaned) continue
    context.assign(ref, cleaned)
    found.photos++
  }
  return found
}

export async function findMetadata(file: File): Promise<FoundMetadata> {
  return stripMetadata(await loadPdf(file))
}

export async function deleteMetadata(file: File): Promise<Blob> {
  const doc = await loadPdf(file)
  stripMetadata(doc)
  return save(doc)
}

// ---------- forms ----------

export type FieldInfo =
  | { name: string; kind: "text"; value: string; multiline: boolean; readOnly: boolean }
  | { name: string; kind: "checkbox"; value: boolean; readOnly: boolean }
  | { name: string; kind: "choice"; value: string; options: string[]; readOnly: boolean }
  | { name: string; kind: "list"; value: string[]; options: string[]; readOnly: boolean }

export type FieldValue = string | boolean | string[]

export async function readForm(file: File): Promise<FieldInfo[]> {
  const doc = await loadPdf(file)
  const fields: FieldInfo[] = []
  for (const f of doc.getForm().getFields()) {
    const name = f.getName()
    const readOnly = f.isReadOnly()
    if (f instanceof PDFTextField) fields.push({ name, kind: "text", value: f.getText() ?? "", multiline: f.isMultiline(), readOnly })
    else if (f instanceof PDFCheckBox) fields.push({ name, kind: "checkbox", value: f.isChecked(), readOnly })
    else if (f instanceof PDFDropdown) fields.push({ name, kind: "choice", value: f.getSelected()[0] ?? "", options: f.getOptions(), readOnly })
    else if (f instanceof PDFRadioGroup) fields.push({ name, kind: "choice", value: f.getSelected() ?? "", options: f.getOptions(), readOnly })
    else if (f instanceof PDFOptionList) fields.push({ name, kind: "list", value: f.getSelected(), options: f.getOptions(), readOnly })
  }
  return fields
}

export async function fillForm(file: File, values: Record<string, FieldValue>, flatten: boolean): Promise<Blob> {
  const doc = await loadPdf(file)
  const form = doc.getForm()
  for (const [name, value] of Object.entries(values)) {
    const f = form.getFieldMaybe(name)
    if (!f || f.isReadOnly()) continue
    if (f instanceof PDFTextField) f.setText(String(value) || undefined)
    else if (f instanceof PDFCheckBox) (value ? f.check() : f.uncheck())
    else if (f instanceof PDFDropdown) (value ? f.select(String(value)) : f.clear())
    else if (f instanceof PDFRadioGroup) (value ? f.select(String(value)) : f.clear())
    else if (f instanceof PDFOptionList) (Array.isArray(value) && value.length ? f.select(value) : f.clear())
  }
  try {
    if (flatten) form.flatten()
    else form.updateFieldAppearances()
  } catch (e) {
    if (e instanceof Error && /cannot encode/i.test(e.message)) throw new Error("A field contains characters the form's font can't show (only Latin text is supported)")
    throw e
  }
  return save(doc)
}

// ---------- compress ----------

export interface CompressOptions {
  /** JPEG quality for re-encoded images, 0–1. */
  quality: number
  /** Longest side in pixels for images; larger ones are downscaled. null keeps the size. */
  maxSide: number | null
}

export interface CompressResult {
  blob: Blob
  before: number
  after: number
  /** Number of images that were re-encoded. */
  images: number
  /** The output wasn't smaller, so the original is returned. */
  unchanged: boolean
}

const name = (s: string) => PDFName.of(s)

/** Undoes PNG predictors (Predictor ≥ 10), which Flate-compressed images often use. */
function unpredictPng(data: Uint8Array, rowBytes: number, bpp: number): Uint8Array {
  const rows = Math.floor(data.length / (rowBytes + 1))
  const out = new Uint8Array(rows * rowBytes)
  for (let y = 0; y < rows; y++) {
    const type = data[y * (rowBytes + 1)]
    const src = y * (rowBytes + 1) + 1
    const dst = y * rowBytes
    for (let x = 0; x < rowBytes; x++) {
      const raw = data[src + x]
      const left = x >= bpp ? out[dst + x - bpp] : 0
      const up = y ? out[dst - rowBytes + x] : 0
      const upLeft = y && x >= bpp ? out[dst - rowBytes + x - bpp] : 0
      let v: number
      switch (type) {
        case 1: v = raw + left; break
        case 2: v = raw + up; break
        case 3: v = raw + ((left + up) >> 1); break
        case 4: {
          const p = left + up - upLeft
          const pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - upLeft)
          v = raw + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft)
          break
        }
        default: v = raw
      }
      out[dst + x] = v & 255
    }
  }
  return out
}

/** Number of color components for DeviceGray/DeviceRGB/ICCBased color spaces; null for anything else. */
function components(dict: PDFDict): number | null {
  const cs = dict.lookup(name("ColorSpace"))
  if (cs === name("DeviceRGB")) return 3
  if (cs === name("DeviceGray")) return 1
  if (cs instanceof PDFArray && cs.lookup(0) === name("ICCBased")) {
    const icc = cs.lookup(1)
    const n = icc instanceof PDFRawStream ? icc.dict.lookup(name("N")) : undefined
    if (n instanceof PDFNumber && (n.asNumber() === 1 || n.asNumber() === 3)) return n.asNumber()
  }
  return null
}

function filters(dict: PDFDict): string[] {
  const f = dict.lookup(name("Filter"))
  if (f instanceof PDFName) return [f.decodeText()]
  if (f instanceof PDFArray) return f.asArray().map((x) => (x instanceof PDFName ? x.decodeText() : "?"))
  return []
}

/** Turns an image XObject into a canvas, or returns null for kinds we leave alone. */
async function imageCanvas(stream: PDFRawStream): Promise<HTMLCanvasElement | null> {
  const { dict } = stream
  if (dict.lookup(name("ImageMask")) === PDFBool.True || dict.has(name("Decode"))) return null
  const width = dict.lookup(name("Width"), PDFNumber).asNumber()
  const height = dict.lookup(name("Height"), PDFNumber).asNumber()
  const n = components(dict)
  if (!n || width < 64 || height < 64) return null
  const fs = filters(dict)
  const canvas = document.createElement("canvas")

  if (fs.length === 1 && fs[0] === "DCTDecode") {
    // Browsers turn a photo by its EXIF rotation and convert its colours by its profile, but PDF readers ignore both:
    // drop them, so the photo keeps its place on the page and its colours.
    const jpeg = withoutPhotoMetadata(stream.contents, { keepProfile: false }) ?? stream.contents
    const bitmap = await createImageBitmap(new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }))
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0)
    bitmap.close()
    return canvas
  }

  if (fs.every((f) => ["FlateDecode", "LZWDecode", "RunLengthDecode", "ASCII85Decode", "ASCIIHexDecode"].includes(f))) {
    const bpc = dict.lookup(name("BitsPerComponent"))
    if (!(bpc instanceof PDFNumber) || bpc.asNumber() !== 8) return null
    const params = dict.lookup(name("DecodeParms"))
    let predictor = 1
    if (params instanceof PDFDict) {
      const p = params.lookup(name("Predictor"))
      predictor = p instanceof PDFNumber ? p.asNumber() : 1
    } else if (params) return null
    if (predictor !== 1 && predictor < 10) return null

    let data = decodePDFRawStream(stream).decode()
    if (predictor >= 10) data = unpredictPng(data, width * n, n)
    if (data.length < width * height * n) return null

    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")!
    const img = ctx.createImageData(width, height)
    const px = img.data
    for (let s = 0, d = 0; d < px.length; s += n, d += 4) {
      px[d] = data[s]
      px[d + 1] = data[n === 3 ? s + 1 : s]
      px[d + 2] = data[n === 3 ? s + 2 : s]
      px[d + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    return canvas
  }
  return null
}

function downscale(canvas: HTMLCanvasElement, maxSide: number | null) {
  const ratio = maxSide ? Math.min(1, maxSide / Math.max(canvas.width, canvas.height)) : 1
  if (ratio === 1) return canvas
  const out = document.createElement("canvas")
  out.width = Math.max(1, Math.round(canvas.width * ratio))
  out.height = Math.max(1, Math.round(canvas.height * ratio))
  const ctx = out.getContext("2d")!
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(canvas, 0, 0, out.width, out.height)
  return out
}

/**
 * Shrinks a PDF by re-encoding its photos as JPEG at the given quality, downscaling the large ones.
 * Text and vector graphics are untouched, so text-only PDFs barely change.
 */
export async function compress(file: File, opts: CompressOptions, onProgress?: (done: number, total: number) => void): Promise<CompressResult> {
  const doc = await loadPdf(file)
  dropUnused(doc) // Don't spend time on images no page shows.
  const context = doc.context
  const images = context
    .enumerateIndirectObjects()
    .filter((entry): entry is [PDFRef, PDFRawStream] => entry[1] instanceof PDFRawStream && entry[1].dict.lookup(name("Subtype")) === name("Image"))

  let count = 0
  for (const [i, [ref, stream]] of images.entries()) {
    onProgress?.(i, images.length)
    try {
      const source = await imageCanvas(stream)
      if (!source) continue
      // An SMask with /Matte must match the image size, so don't resize those.
      const smask = stream.dict.lookup(name("SMask"))
      const keepSize = smask instanceof PDFRawStream && smask.dict.has(name("Matte"))
      const canvas = keepSize ? source : downscale(source, opts.maxSide)
      const bytes = await canvasBytes(canvas, "image/jpeg", opts.quality)
      if (bytes.length >= stream.contents.length * 0.9) continue

      const dict = stream.dict.clone(context)
      dict.set(name("Filter"), name("DCTDecode"))
      dict.delete(name("DecodeParms"))
      dict.set(name("Width"), PDFNumber.of(canvas.width))
      dict.set(name("Height"), PDFNumber.of(canvas.height))
      dict.set(name("BitsPerComponent"), PDFNumber.of(8))
      // Canvas JPEGs are always 3-component.
      if (components(stream.dict) === 1) dict.set(name("ColorSpace"), name("DeviceRGB"))
      context.assign(ref, PDFRawStream.of(dict, bytes))
      count++
    } catch {
      // Leave images we can't decode as they are.
    }
  }
  onProgress?.(images.length, images.length)

  const blob = await save(doc)
  const unchanged = blob.size >= file.size
  return { blob: unchanged ? file : blob, before: file.size, after: unchanged ? file.size : blob.size, images: count, unchanged }
}
