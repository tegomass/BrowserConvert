/** Upper bound on images pulled from a single document, to keep the list and memory manageable. */
export const MAX_IMAGES = 200

export interface Extraction {
  files: File[]
  /** "images" when embedded pictures were found, "pages" when pages were rendered instead (PDF only). */
  source: "images" | "pages"
  pageCount?: number
  truncated: boolean
  /** Embedded pictures in formats browsers can't open (EMF/WMF vector drawings). */
  skipped: number
}

export async function digest(file: Blob) {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer())
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("")
}

/** Collects files while dropping exact duplicates and stopping at MAX_IMAGES. */
export class ImageCollector {
  readonly files: File[] = []
  private hashes = new Set<string>()

  get full() {
    return this.files.length >= MAX_IMAGES
  }

  /** Returns false when the file was a duplicate (or the collector is full). */
  async add(file: File) {
    if (this.full) return false
    const hash = await digest(file)
    if (this.hashes.has(hash)) return false
    this.hashes.add(hash)
    this.files.push(file)
    return true
  }
}
