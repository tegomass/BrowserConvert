import { detectFormat, FORMATS } from "./formats"

/** Upper bound on files taken from one archive, to keep the list and memory manageable. */
export const MAX_ARCHIVE_FILES = 500

export interface ArchiveContents {
  /** Files we can read (images, documents and nested ZIPs), in the archive's order. */
  files: File[]
  /** Files skipped because their format isn't supported. */
  unsupported: number
  truncated: boolean
}

// macOS resource forks and hidden files (.DS_Store, Thumbs.db) aren't the user's images.
const JUNK = /(^|\/)(__MACOSX\/|\.)|(^|\/)(thumbs\.db|desktop\.ini)$/i

const byPath = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

/** Reads a ZIP and returns the supported files inside it, folders flattened. */
export async function extractZip(archive: File): Promise<ArchiveContents> {
  const { default: JSZip } = await import("jszip")
  const zip = await JSZip.loadAsync(archive)
  const entries = Object.values(zip.files)
    .filter((e) => !e.dir && !JUNK.test(e.name))
    .sort((a, b) => byPath.compare(a.name, b.name))

  const files: File[] = []
  let unsupported = 0
  for (const entry of entries) {
    if (files.length >= MAX_ARCHIVE_FILES) return { files, unsupported, truncated: true }
    const name = entry.name.split("/").pop()!
    const blob = await entry.async("blob")
    const format = await detectFormat(Object.assign(blob, { name }))
    if (!format) {
      unsupported++
      continue
    }
    // Entries have no MIME type: give them one so later steps recognise them.
    files.push(new File([blob], name, { type: FORMATS[format].mime, lastModified: entry.date?.getTime() }))
  }
  return { files, unsupported, truncated: false }
}
