import { PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString, type PDFContext } from "pdf-lib"
import { openPdf, renderPage } from "@/lib/pdf"

export const name = (s: string) => PDFName.of(s)

export const pdfFile = (content: BlobPart, fileName = "test.pdf") => new File([content], fileName, { type: "application/pdf" })

/** One character per byte, so positions in the text are positions in the file. */
export const toBytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0))
export const toText = (bytes: Uint8Array) => {
  let text = ""
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return text
}

export async function saveDoc(doc: PDFDocument) {
  // pdf-lib would draw the form fields again and leave the first drawings in the file, unused.
  return pdfFile((await doc.save({ useObjectStreams: false, updateFieldAppearances: false })) as Uint8Array<ArrayBuffer>)
}

async function inflate(data: Uint8Array<ArrayBuffer>) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate")).getReader()
  let text = ""
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) text += toText(part.value)
  } catch {
    // Not compressed, or followed by other bytes: keep what was read.
  }
  return text
}

/** Everything the file holds as searchable text, without using pdf-lib: raw bytes, unpacked streams and hexadecimal strings. */
export async function contentOf(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const raw = toText(bytes)
  const parts = [raw]
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const start = m.index + m[0].length
    const end = raw.indexOf("endstream", start)
    if (end > start) parts.push(await inflate(bytes.slice(start, end)))
  }
  const all = parts.join("\n")
  const hex = [...all.matchAll(/<([0-9A-Fa-f]{4,})>/g)].map((m) => (m[1].match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join(""))
  return [all, ...hex].join("\n").replaceAll("\0", "")
}

/** What a PDF reader shows: the rendered pages, with their text and the document's own details. */
export async function view(file: Blob) {
  const { doc, close } = await openPdf(pdfFile(file))
  const pages: ImageData[] = []
  let text = ""
  for (let p = 1; p <= doc.numPages; p++) {
    const canvas = await renderPage(doc, p, { maxSide: 400 })
    pages.push(canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height))
    text += (await (await doc.getPage(p)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join("|")
  }
  const { info, metadata } = await doc.getMetadata()
  await close()
  return { pages, text, info: info as Record<string, unknown>, hasXmp: !!metadata }
}

/** Average difference between two renderings, from 0 (identical) to 255. */
export function difference(a: ImageData, b: ImageData) {
  if (a.width !== b.width || a.height !== b.height) return 255
  let sum = 0
  for (let i = 0; i < a.data.length; i++) sum += Math.abs(a.data[i] - b.data[i])
  return sum / a.data.length
}

export const xmpBlock = (context: PDFContext, inner: string) =>
  context.register(
    context.stream(
      `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${inner}</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`,
      { Type: "Metadata", Subtype: "XML" },
    ),
  )

export const xmpProperties = (author: string) =>
  `<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/">
    <dc:creator><rdf:Seq><rdf:li>${author}</rdf:li></rdf:Seq></dc:creator><xmpMM:DocumentID>uuid:keep-me</xmpMM:DocumentID>
  </rdf:Description>`

/** A form that another app saved twice: the values of the first save ("OLDVALUE…") are still in the file. */
export async function savedTwice() {
  const doc = await PDFDocument.create()
  const { context } = doc
  const page = doc.addPage([400, 300])
  page.drawText("Visible page text", { x: 40, y: 200 })
  const city = doc.getForm().createTextField("city")
  city.setText("Paris")
  city.addToPage(page, { x: 150, y: 50, width: 100, height: 20 })
  doc.setTitle("OLDVALUE title")
  doc.setAuthor("OLDVALUE author")
  doc.catalog.set(name("Metadata"), xmpBlock(context, xmpProperties("OLDVALUE xmp")))
  page.node.set(name("PieceInfo"), context.obj({ SomeApp: { Private: PDFString.of("SECRET app data") } }))
  const first = toText(new Uint8Array(await (await saveDoc(doc)).arrayBuffer()))

  const root = /\/Root (\d+) 0 R/.exec(first)![1]
  const size = Number(/\/Size (\d+)/.exec(first)![1])
  const previous = /startxref\s+(\d+)/.exec(first)![1]
  const catalog = new RegExp(`\\n${root} 0 obj\\n([\\s\\S]*?)\\nendobj`).exec(first)![1]
  const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">${xmpProperties("SECRET author")}</rdf:RDF></x:xmpmeta>`
  const objects: [id: string | number, body: string][] = [
    [root, catalog.replace(/\/Metadata \d+ 0 R/, `/Metadata ${size + 1} 0 R`)],
    [size, "<< /Title (SECRET title) /Author (SECRET author) /Company (SECRET company) /CreationDate (D:20260102030405Z) >>"],
    [size + 1, `<< /Type /Metadata /Subtype /XML /Length ${xmp.length} >>\nstream\n${xmp}\nendstream`],
  ]
  let body = `${first}\n`
  let index = "xref\n"
  for (const [id, content] of objects) {
    index += `${id} 1\n${String(body.length).padStart(10, "0")} 00000 n \n`
    body += `${id} 0 obj\n${content}\nendobj\n`
  }
  const id = "<53454352455449443132333435363738>"
  const trailer = `trailer\n<< /Size ${size + 2} /Root ${root} 0 R /Info ${size} 0 R /Prev ${previous} /ID [${id} ${id}] >>`
  return pdfFile(toBytes(`${body}${index}${trailer}\nstartxref\n${body.length}\n%%EOF\n`))
}

/**
 * A PDF with two indexes of its objects, laid out like Adobe's "fast web view" files. Only the first one, which
 * the end of the file points to, says where the properties are.
 */
export function twoIndexes(kind: "table" | "stream", extra = "") {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] >>",
    "<< /Title (My title) /Author (Ann) /Company (My company) /CreationDate (D:20200102030405Z) >>",
  ]
  const details = `/Size 7 /Root 1 0 R /Info 4 0 R /ID [<00112233> <00112233>] ${extra}`
  const header = "%PDF-1.5\n"
  const build = (offsets: number[]) => {
    let index: string
    if (kind === "table") {
      const rows = offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")
      index = `xref\n0 1\n0000000000 65535 f \n1 5\n${rows}trailer\n<< ${details} >>\nstartxref\n0\n%%EOF\n`
    } else {
      const rows = offsets.map((o) => String.fromCharCode(1, o >> 8, o & 255, 0)).join("")
      index = `6 0 obj\n<< /Type /XRef /W [1 2 1] /Index [1 5] /Length ${rows.length} ${details} >>\nstream\n${rows}\nendstream\nendobj\n`
    }
    let body = header + index
    const found: number[] = []
    for (const [i, o] of [...objects, "<< /Type /XRef /Size 1 /W [1 1 1] /Length 3 >>\nstream\n\0\0\0\nendstream"].entries()) {
      found.push(body.length)
      body += `${i + 1} 0 obj\n${o}\nendobj\n`
    }
    return { body: `${body}startxref\n${header.length}\n%%EOF\n`, found }
  }
  // The index has the same length whatever the positions are, so the second pass has the right ones.
  return pdfFile(toBytes(build(build(objects.map(() => 0).concat(0)).found).body))
}

/** A detailed picture with four different corners, so that a turned or mirrored copy is easy to tell apart. */
export async function photo(orientation?: number) {
  const canvas = document.createElement("canvas")
  canvas.width = 640
  canvas.height = 400
  const ctx = canvas.getContext("2d")!
  for (const [i, color] of ["#c0392b", "#2980b9", "#27ae60", "#f1c40f"].entries()) {
    ctx.fillStyle = color
    ctx.fillRect((i % 2) * 320, i > 1 ? 200 : 0, 320, 200)
  }
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = `rgba(${(i * 7) % 255}, ${(i * 13) % 255}, ${(i * 29) % 255}, 0.25)`
    ctx.fillRect((i * 97) % 640, (i * 61) % 400, 9, 9)
  }
  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), "image/jpeg", 1))
  const jpeg = new Uint8Array(await blob.arrayBuffer())
  if (!orientation) return jpeg
  // An EXIF block as cameras write it: the camera's name and the way the camera was held.
  const maker = "SECRETCAM\0"
  const exif = `Exif\0\0MM\0*\0\0\0\x08\0\x02\x01\x0f\0\x02\0\0\0${String.fromCharCode(maker.length)}\0\0\0\x26\x01\x12\0\x03\0\0\0\x01\0${String.fromCharCode(orientation)}\0\0\0\0\0\0${maker}`
  return new Uint8Array([...jpeg.subarray(0, 2), 0xff, 0xe1, 0, exif.length + 2, ...toBytes(exif), ...jpeg.subarray(2)])
}

/** The same photo with a colour profile that makes it look much lighter in apps that apply it. */
export function withProfile(jpeg: Uint8Array) {
  const u32 = (...values: number[]) => values.map((n) => String.fromCharCode((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255)).join("")
  const xyz = (...values: number[]) => `XYZ \0\0\0\0${u32(...values.map((v) => Math.round(v * 65536)))}`
  const linear = `curv${u32(0, 0)}`
  const text = "Test\0"
  const tags = {
    desc: `desc${u32(0, text.length)}${text}${"\0".repeat(78)}`,
    cprt: `text${u32(0)}${text}`,
    wtpt: xyz(0.9642, 1, 0.8249),
    rXYZ: xyz(0.4361, 0.2225, 0.0139),
    gXYZ: xyz(0.3851, 0.7169, 0.0971),
    bXYZ: xyz(0.1431, 0.0606, 0.7141),
    rTRC: linear,
    gTRC: linear,
    bTRC: linear,
  }
  const names = Object.keys(tags)
  let index = u32(names.length)
  let data = ""
  for (const [tag, value] of Object.entries(tags)) {
    index += tag + u32(128 + 4 + names.length * 12 + data.length, value.length)
    data += value.padEnd(Math.ceil(value.length / 4) * 4, "\0")
  }
  const size = 128 + index.length + data.length
  const header = `${u32(size, 0, 0x02100000)}mntrRGB XYZ ${u32(0x07e90001, 0x00010000, 0)}acsp${u32(0, 0, 0, 0, 0, 0, 0)}${u32(0xf6d6, 0x10000, 0xd32d)}`.padEnd(128, "\0")
  const segment = `ICC_PROFILE\0\x01\x01${header}${index}${data}`
  const length = segment.length + 2
  return new Uint8Array([...jpeg.subarray(0, 2), 0xff, 0xe2, length >> 8, length & 255, ...toBytes(segment), ...jpeg.subarray(2)])
}

/** The pixels of a JPEG as the browser decodes it. */
export async function pixels(jpeg: Uint8Array) {
  const bitmap = await createImageBitmap(new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }))
  const canvas = document.createElement("canvas")
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(bitmap, 0, 0)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

/** The image files stored in a PDF. */
export async function imagesIn(file: Blob) {
  const { context } = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false })
  return context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .filter((object): object is PDFRawStream => object instanceof PDFRawStream && object.dict.lookup(name("Subtype")) === name("Image"))
    .map((image) => image.contents)
}

/** A PDF marked as encrypted. With `unreadable`, it also has compressed objects that make no sense without the password. */
export async function protectedPdf({ unreadable = false } = {}) {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const { context } = doc
  doc.addPage([200, 100])
  context.trailerInfo.Encrypt = context.register(context.obj({ Filter: "Standard", V: 2, R: 3, Length: 128, P: -4 }))
  if (unreadable) context.register(context.stream("\x8f\x13(\xc2<</\x07\xee", { Type: "ObjStm", N: 5, First: 9 }))
  return pdfFile((await doc.save({ useObjectStreams: unreadable })) as Uint8Array<ArrayBuffer>)
}

/** One page per photo, each stored as it is, without pdf-lib reading it. */
export async function photosPdf(photos: Uint8Array[]) {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const { context } = doc
  for (const data of photos) {
    const image = context.stream(data, { Type: "XObject", Subtype: "Image", Width: 640, Height: 400, BitsPerComponent: 8, ColorSpace: "DeviceRGB", Filter: "DCTDecode" })
    const page = doc.addPage([640, 400])
    page.node.setXObject(name("Photo"), context.register(image))
    page.node.set(name("Contents"), context.register(context.stream("q 640 0 0 400 0 0 cm /Photo Do Q")))
  }
  return saveDoc(doc)
}

/** A form with one text field, "city", that holds the given text. */
export async function cityForm(text: string, change?: (doc: PDFDocument) => void) {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const page = doc.addPage([400, 300])
  const city = doc.getForm().createTextField("city")
  city.setText(text)
  city.addToPage(page, { x: 20, y: 200, width: 200, height: 24 })
  change?.(doc)
  return saveDoc(doc)
}

/**
 * What the first version of "Fill a form" saved after changing the city from Zanzibar to Lyon:
 * nothing uses the old value any more, but it's still in the file.
 */
export const filledBefore = () =>
  cityForm("Lyon", ({ context }) => {
    context.register(context.stream("BT (Zanzibar) Tj ET", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 200, 24] }))
    context.register(PDFHexString.fromText("Zanzibar"))
  })
