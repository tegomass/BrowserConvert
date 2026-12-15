export type FormatId =
  | "jpg"
  | "png"
  | "webp"
  | "gif"
  | "bmp"
  | "ico"
  | "tiff"
  | "avif"
  | "svg"
  | "heic"
  | "pdf"
  | "doc"
  | "docx"
  | "pptx"
  | "xlsx"
  | "zip"

export interface FormatInfo {
  id: FormatId
  label: string
  mime: string
  ext: string
  description: string
  /** Can be produced as output. AVIF is checked at runtime since encoding support varies by browser. */
  output: boolean
  /** Accepts a quality setting when encoding. */
  lossy?: boolean
  /** Supports an alpha channel. */
  alpha?: boolean
}

export const FORMATS: Record<FormatId, FormatInfo> = {
  jpg: { id: "jpg", label: "JPG", mime: "image/jpeg", ext: "jpg", description: "Universal photo format", output: true, lossy: true },
  png: { id: "png", label: "PNG", mime: "image/png", ext: "png", description: "Lossless with transparency", output: true, alpha: true },
  webp: { id: "webp", label: "WEBP", mime: "image/webp", ext: "webp", description: "Modern web format, small files", output: true, lossy: true, alpha: true },
  avif: { id: "avif", label: "AVIF", mime: "image/avif", ext: "avif", description: "Next-gen, smallest files", output: true, lossy: true, alpha: true },
  gif: { id: "gif", label: "GIF", mime: "image/gif", ext: "gif", description: "256 colors, wide support", output: true, alpha: true },
  bmp: { id: "bmp", label: "BMP", mime: "image/bmp", ext: "bmp", description: "Uncompressed bitmap", output: true },
  ico: { id: "ico", label: "ICO", mime: "image/x-icon", ext: "ico", description: "Windows icon / favicon", output: true, alpha: true },
  tiff: { id: "tiff", label: "TIFF", mime: "image/tiff", ext: "tiff", description: "Print & archival", output: true, alpha: true },
  svg: { id: "svg", label: "SVG", mime: "image/svg+xml", ext: "svg", description: "Vector graphics", output: true, alpha: true },
  heic: { id: "heic", label: "HEIC", mime: "image/heic", ext: "heic", description: "iPhone photos", output: false },
  pdf: { id: "pdf", label: "PDF", mime: "application/pdf", ext: "pdf", description: "Extracts embedded images", output: false },
  docx: { id: "docx", label: "DOCX", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: "docx", description: "Extracts Word images", output: false },
  doc: { id: "doc", label: "DOC", mime: "application/msword", ext: "doc", description: "Extracts Word 97–2003 images", output: false },
  pptx: { id: "pptx", label: "PPTX", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ext: "pptx", description: "Extracts PowerPoint images", output: false },
  xlsx: { id: "xlsx", label: "XLSX", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: "xlsx", description: "Extracts Excel images", output: false },
  zip: { id: "zip", label: "ZIP", mime: "application/zip", ext: "zip", description: "Converts every image inside", output: false },
}

/** Inputs that are containers: their embedded images (or, for ZIP, their files) are extracted and added to the list. */
export const DOCUMENT_FORMATS: FormatId[] = ["pdf", "docx", "doc", "pptx", "xlsx", "zip"]

export const INPUT_ACCEPT = [
  "image/*",
  ".heic",
  ".heif",
  ".ico",
  ".tif",
  ".tiff",
  ".avif",
  ".pdf",
  "application/pdf",
  ".doc",
  ".docx",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx",
  ".xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".zip",
  "application/zip",
  "application/x-zip-compressed",
].join(",")

const EXT_ALIASES: Record<string, FormatId> = {
  jpg: "jpg",
  jpeg: "jpg",
  jfif: "jpg",
  jpe: "jpg",
  png: "png",
  apng: "png",
  webp: "webp",
  gif: "gif",
  bmp: "bmp",
  dib: "bmp",
  ico: "ico",
  cur: "ico",
  tif: "tiff",
  tiff: "tiff",
  avif: "avif",
  svg: "svg",
  heic: "heic",
  heif: "heic",
  pdf: "pdf",
  doc: "doc",
  dot: "doc",
  docx: "docx",
  docm: "docx",
  dotx: "docx",
  dotm: "docx",
  pptx: "pptx",
  pptm: "pptx",
  potx: "pptx",
  potm: "pptx",
  ppsx: "pptx",
  ppsm: "pptx",
  xlsx: "xlsx",
  xlsm: "xlsx",
  xltx: "xlsx",
  xltm: "xlsx",
  zip: "zip",
}

function startsWith(bytes: Uint8Array, sig: number[], offset = 0) {
  return sig.every((b, i) => bytes[offset + i] === b)
}

function ascii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.subarray(start, end))
}

/** Sniffs the real format from the file's first bytes, falling back to MIME type and file extension. */
export async function detectFormat(file: Blob & { name?: string }): Promise<FormatId | null> {
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer())

  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpg"
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "png"
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp"
  if (ascii(bytes, 0, 4) === "GIF8") return "gif"
  if (ascii(bytes, 0, 5) === "%PDF-") return "pdf"
  if (ascii(bytes, 0, 2) === "BM") return "bmp"
  if (startsWith(bytes, [0, 0, 1, 0]) || startsWith(bytes, [0, 0, 2, 0])) return "ico"
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0]) || startsWith(bytes, [0x4d, 0x4d, 0, 0x2a])) return "tiff"
  if (ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12)
    if (brand === "avif" || brand === "avis") return "avif"
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand)) return "heic"
  }
  const head = ascii(bytes, 0, bytes.length).trimStart().toLowerCase()
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && file.type === "image/svg+xml")) return "svg"

  const byMime = Object.values(FORMATS).find((f) => f.mime === file.type)
  if (byMime) return byMime.id

  const ext = file.name?.split(".").pop()?.toLowerCase()
  if (ext && EXT_ALIASES[ext]) return EXT_ALIASES[ext]
  if (head.startsWith("<?xml")) return "svg"
  // Office files are ZIPs too, but they were recognised above by MIME type or extension.
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || file.type === "application/x-zip-compressed") return "zip"
  return null
}

/** Default target: JPG, unless the source is already JPG, then PNG. */
export function defaultOutputFor(input: FormatId | null): FormatId {
  return input === "jpg" ? "png" : "jpg"
}

let avifSupport: Promise<boolean> | null = null

/** Browsers silently fall back to PNG when they cannot encode a type, so we check the result's MIME type. */
export function canEncodeAvif(): Promise<boolean> {
  avifSupport ??= new Promise((resolve) => {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 1
    canvas.toBlob((b) => resolve(b?.type === "image/avif"), "image/avif")
  })
  return avifSupport
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}
