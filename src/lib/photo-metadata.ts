// Removes metadata from photo files without decoding them, so the picture itself doesn't change.

const startsWith = (data: Uint8Array, at: number, text: string) => [...text].every((c, i) => data[at + i] === c.charCodeAt(0))

function join(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** Comments and application segments are metadata, except the few a decoder uses to get the colours right. */
function isJpegMetadata(marker: number, data: Uint8Array, body: number, keepProfile: boolean) {
  if (marker === 0xfe) return true
  if (marker < 0xe0 || marker > 0xef) return false
  if (marker === 0xe0) return !startsWith(data, body, "JFIF\0")
  if (marker === 0xe2) return !keepProfile || !startsWith(data, body, "ICC_PROFILE\0")
  if (marker === 0xee) return !startsWith(data, body, "Adobe")
  return true
}

/** Position of the next marker after compressed picture data, where FF 00 and FF D0–D7 are part of the data. */
function endOfScan(data: Uint8Array, from: number) {
  let at = data.indexOf(0xff, from)
  while (at !== -1 && at + 1 < data.length) {
    const next = data[at + 1]
    if (next !== 0 && next !== 0xff && (next < 0xd0 || next > 0xd7)) return at
    at = data.indexOf(0xff, at + 1)
  }
  return data.length
}

function cleanJpeg(data: Uint8Array, keepProfile: boolean): Uint8Array | null {
  const parts = [data.subarray(0, 2)]
  let removed = false
  let at = 2
  while (at + 4 <= data.length && data[at] === 0xff) {
    const marker = data[at + 1]
    if (marker === 0xff) {
      at++ // padding before a marker
      continue
    }
    if (marker === 0xd9) break
    const end = at + 2 + ((data[at + 2] << 8) | data[at + 3])
    if (end < at + 4 || end > data.length) break
    if (isJpegMetadata(marker, data, at + 4, keepProfile)) {
      removed = true
      at = end
      continue
    }
    const next = marker === 0xda ? endOfScan(data, end) : end
    parts.push(data.subarray(at, next))
    at = next
  }

  const rest = data.subarray(at)
  const ended = rest[0] === 0xff && rest[1] === 0xd9
  // Phones append previews and depth maps after the end of the picture, each with its own EXIF.
  const extra = ended && rest.subarray(2).some((b) => b !== 0 && b !== 0x0a && b !== 0x0d && b !== 0x20)
  parts.push(extra ? rest.subarray(0, 2) : rest)
  return removed || extra ? join(parts) : null
}

const JP2_METADATA = ["uuid", "uinf", "xml ", "jp2i"]

function cleanJpeg2000(data: Uint8Array): Uint8Array | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const parts: Uint8Array[] = []
  let removed = false
  let at = 0
  while (at + 8 <= data.length) {
    // A size of 0 means "up to the end", and 1 means the real size follows on 8 bytes.
    let size = view.getUint32(at)
    if (size === 1 && at + 16 <= data.length) size = Number(view.getBigUint64(at + 8))
    if (size < 8 || at + size > data.length) size = data.length - at
    if (JP2_METADATA.some((type) => startsWith(data, at + 4, type))) removed = true
    else parts.push(data.subarray(at, at + size))
    at += size
  }
  parts.push(data.subarray(at))
  return removed ? join(parts) : null
}

/**
 * Returns a JPEG or JPEG 2000 file without its EXIF, GPS, XMP, IPTC, comments and embedded previews,
 * or null when it has none. The encoder's name inside JPEG 2000 picture data is left in.
 * The colour profile of a JPEG stays, unless `keepProfile` is false.
 */
export function withoutPhotoMetadata(data: Uint8Array, { keepProfile = true } = {}): Uint8Array | null {
  if (startsWith(data, 4, "jP  ")) return cleanJpeg2000(data)
  // Some files have stray bytes before the picture; readers skip them.
  const start = data.indexOf(0xff)
  return start !== -1 && data[start + 1] === 0xd8 ? cleanJpeg(data.subarray(start), keepProfile) : null
}
