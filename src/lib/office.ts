import { ImageCollector, type Extraction } from "./extract-utils"

// Office stores clip-art and diagrams as EMF/WMF vector drawings, which browsers can't open.
const UNSUPPORTED_MEDIA = /\.(emf|wmf|emz|wmz|pict?)$/i
// Media folders can also hold video, audio and HD Photo (.wdp) files; only these are images we can use.
const IMAGE_MEDIA = /\.(png|jpe?g|jfif|gif|bmp|tiff?|webp|svg|ico)$/i

const baseName = (file: File, ext: RegExp) => file.name.replace(ext, "") || "document"

export type OoxmlKind = "docx" | "pptx" | "xlsx"

// Each Office Open XML format keeps its pictures in its own media folder next to its main part.
const OOXML: Record<OoxmlKind, { mainPart: string; media: RegExp; ext: RegExp; label: string }> = {
  docx: { mainPart: "word/document.xml", media: /^word\/media\//i, ext: /\.(docx|docm|dotx|dotm)$/i, label: "Word document" },
  pptx: { mainPart: "ppt/presentation.xml", media: /^ppt\/media\//i, ext: /\.(pptx|pptm|potx|potm|ppsx|ppsm)$/i, label: "PowerPoint presentation" },
  xlsx: { mainPart: "xl/workbook.xml", media: /^xl\/media\//i, ext: /\.(xlsx|xlsm|xltx|xltm)$/i, label: "Excel workbook" },
}

/**
 * DOCX, PPTX and XLSX are ZIP archives with pictures stored as-is in a media folder,
 * so they come out byte-for-byte in their original format (no re-encoding).
 */
export async function extractOoxmlImages(file: File, kind: OoxmlKind): Promise<Extraction> {
  const spec = OOXML[kind]
  const { default: JSZip } = await import("jszip")
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  if (!zip.file(spec.mainPart)) throw new Error(`Not a ${spec.label}`)

  const base = baseName(file, spec.ext)
  const media = Object.values(zip.files)
    .filter((entry) => !entry.dir && spec.media.test(entry.name))
    // Natural sort so image2 comes before image10, which roughly follows document order.
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

  const collector = new ImageCollector()
  let skipped = 0
  for (const entry of media) {
    if (collector.full) break
    const name = entry.name.split("/").pop()!
    if (UNSUPPORTED_MEDIA.test(name)) {
      skipped++
      continue
    }
    if (!IMAGE_MEDIA.test(name)) continue
    await collector.add(new File([await entry.async("blob")], `${base}-${name}`))
  }
  return { files: collector.files, source: "images", truncated: collector.full, skipped }
}

function u16be(b: Uint8Array, i: number) {
  return (b[i] << 8) | b[i + 1]
}

function u32be(b: Uint8Array, i: number) {
  return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Returns the end offset of a PNG starting at `start` by walking its chunks, or -1 if malformed. */
function pngEnd(b: Uint8Array, start: number) {
  let pos = start + 8
  while (pos + 12 <= b.length) {
    const length = u32be(b, pos)
    const type = String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7])
    pos += 12 + length
    if (type === "IEND") return pos <= b.length ? pos : -1
    if (!/^[A-Za-z]{4}$/.test(type)) return -1
  }
  return -1
}

/**
 * Returns the end offset of a JPEG starting at `start`, or -1 if malformed. Walks marker segments
 * by their declared lengths (so EXIF thumbnails inside APP1 are skipped over, not mistaken for the
 * end), then scans entropy-coded data where 0xFF is always followed by 0x00 or a restart marker.
 */
function jpegEnd(b: Uint8Array, start: number) {
  let pos = start + 2
  while (pos + 4 <= b.length) {
    if (b[pos] !== 0xff) return -1
    const marker = b[pos + 1]
    if (marker === 0xd9) return pos + 2
    if (marker === 0xff) {
      pos++ // fill byte
      continue
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      pos += 2
      continue
    }
    pos += 2 + u16be(b, pos + 2)
    if (marker === 0xda) {
      while (pos + 1 < b.length && !(b[pos] === 0xff && b[pos + 1] !== 0 && (b[pos + 1] < 0xd0 || b[pos + 1] > 0xd7))) pos++
    }
  }
  return -1
}

/** Finds complete PNG and JPEG files embedded anywhere in a byte stream. */
function* scanImages(b: Uint8Array<ArrayBuffer>): Generator<{ ext: string; data: Uint8Array<ArrayBuffer> }> {
  for (let i = 0; i < b.length - 8; i++) {
    let end = -1
    let ext = ""
    if (b[i] === 0x89 && PNG_SIG.every((v, k) => b[i + k] === v)) {
      end = pngEnd(b, i)
      ext = "png"
    } else if (b[i] === 0xff && b[i + 1] === 0xd8 && b[i + 2] === 0xff) {
      end = jpegEnd(b, i)
      ext = "jpg"
    }
    if (end > i) {
      yield { ext, data: b.slice(i, end) }
      i = end - 1
    }
  }
}

/**
 * Legacy .doc files are OLE compound files. Pictures (BLIPs) are stored uncompressed inside its
 * streams, mostly "Data", so we unpack the container and scan each stream for PNG/JPEG data.
 * Streams are split into sectors that needn't be contiguous on disk, which is why we can't just
 * scan the raw file.
 */
export async function extractDocImages(file: File): Promise<Extraction> {
  const CFB = await import("cfb")
  const container = CFB.read(new Uint8Array(await file.arrayBuffer()), { type: "array" })
  const base = baseName(file, /\.(doc|dot)$/i)
  const collector = new ImageCollector()

  let n = 0
  for (const entry of container.FileIndex) {
    // type 2 = stream; skip storages and the root entry.
    if (entry.type !== 2 || !entry.content?.length) continue
    const bytes = new Uint8Array(entry.content as ArrayLike<number>)
    for (const { ext, data } of scanImages(bytes)) {
      if (collector.full) break
      if (await collector.add(new File([data], `${base}-image${n + 1}.${ext}`))) n++
    }
  }
  return { files: collector.files, source: "images", truncated: collector.full, skipped: 0 }
}
