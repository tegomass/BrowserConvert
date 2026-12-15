import { toast } from "sonner"
import { MAX_ARCHIVE_FILES } from "./archive"
import { MAX_IMAGES, type Extraction } from "./extract-utils"
import { FORMATS } from "./formats"

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** "a.pdf", "a.pdf and b.pdf" or "a.pdf, b.pdf and 3 more", so a toast stays short however many files there are. */
function names(list: string[], shown = 2) {
  if (list.length <= shown + 1) return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]
  return `${list.slice(0, shown).join(", ")} and ${list.length - shown} more`
}

const notes = (parts: (string | false | 0)[]) => parts.filter(Boolean).join(". ") || undefined

/**
 * Reports one batch of added files with one toast per kind of step (opening ZIPs, extracting from
 * documents, duplicates), each updated in place as files are processed instead of one toast per file.
 */
export class AddReport {
  private readonly id = crypto.randomUUID()
  private readonly zipToast = `${this.id}-zip`
  private readonly docToast = `${this.id}-doc`
  private readonly dupToast = `${this.id}-dup`

  private zips = { total: 0, done: 0, files: 0, unsupported: 0, truncated: 0, failed: [] as string[], locked: [] as string[], tooDeep: [] as string[] }
  private docs = { total: 0, done: 0, withImages: 0, images: 0, withPages: 0, pages: 0, empty: [] as string[], failed: [] as string[], locked: [] as string[], truncated: 0, skipped: 0 }
  private copies = 0
  private similar = 0

  /** Counts documents up front so the progress shows "3 of 7" rather than growing one by one. */
  expectDocuments(n: number) {
    this.docs.total += n
  }

  openingZip(name: string) {
    this.zips.total++
    toast.loading(this.zips.total > 1 ? `Opening ZIPs (${this.zips.done + 1} of ${this.zips.total})…` : "Opening ZIP…", { id: this.zipToast, description: name })
  }

  zipOpened(contents: { files: File[]; unsupported: number; truncated: boolean }) {
    this.zips.done++
    // A ZIP inside is opened in turn, so it isn't counted as a file.
    this.zips.files += contents.files.filter((f) => f.type !== FORMATS.zip.mime).length
    this.zips.unsupported += contents.unsupported
    if (contents.truncated) this.zips.truncated++
    this.showZips()
  }

  zipFailed(name: string, locked: boolean) {
    this.zips.done++
    ;(locked ? this.zips.locked : this.zips.failed).push(name)
    this.showZips()
  }

  zipTooDeep(name: string) {
    this.zips.tooDeep.push(name)
  }

  extracting(name: string) {
    const { done, total } = this.docs
    toast.loading(total > 1 ? `Extracting images (${done + 1} of ${total})…` : "Extracting images…", { id: this.docToast, description: name })
  }

  extracted(name: string, { files, source, truncated, skipped }: Extraction) {
    const d = this.docs
    d.done++
    if (!files.length) d.empty.push(name)
    else if (source === "pages") {
      d.withPages++
      d.pages += files.length
    } else {
      d.withImages++
      d.images += files.length
    }
    if (truncated) d.truncated++
    d.skipped += skipped
  }

  extractFailed(name: string, locked: boolean) {
    this.docs.done++
    ;(locked ? this.docs.locked : this.docs.failed).push(name)
  }

  duplicates(copies: number, similar: number) {
    this.copies += copies
    this.similar += similar
    if (!this.copies && !this.similar) return
    const parts = [this.copies && `${this.copies} exact ${this.copies === 1 ? "copy" : "copies"} skipped`, this.similar && `${this.similar} marked as look-alikes`]
    toast.info("Duplicates found", { id: this.dupToast, description: notes(parts) })
  }

  /** Shows what the ZIPs held so far, as soon as each one is open: their contents are still being added. */
  private showZips() {
    const z = this.zips
    const opened = z.total - z.failed.length - z.locked.length
    const title = !z.files
      ? z.total > 1 ? "No images or documents found in the ZIPs" : "No images or documents found in the ZIP"
      : `Added ${plural(z.files, "file")} from ${plural(opened, "ZIP")}`
    const description = notes([
      z.unsupported && `${plural(z.unsupported, "unsupported file")} skipped`,
      z.truncated && `Stopped at the ${MAX_ARCHIVE_FILES}-file limit`,
      z.locked.length && `Password-protected: ${names(z.locked)}`,
      z.failed.length && `Could not open ${names(z.failed)}`,
      z.tooDeep.length && `Nested too deep to open: ${names(z.tooDeep)}`,
    ])
    const problems = z.failed.length + z.locked.length + z.tooDeep.length
    const show = !z.files && problems ? toast.error : !z.files || problems ? toast.warning : toast.success
    show(title, { id: this.zipToast, description })
  }

  /** Replaces the loading toasts with their final summaries. */
  finish() {
    if (this.zips.total || this.zips.tooDeep.length) this.showZips()

    const d = this.docs
    if (d.done) {
      const found = [d.images && `${plural(d.images, "image")} from ${plural(d.withImages, "document")}`, d.pages && `${plural(d.pages, "page")} rendered as images`].filter(Boolean)
      const title = found.length ? `Extracted ${found.join(" and ")}` : d.done > 1 ? "No images found in the documents" : "No images found"
      const description = notes([
        d.withPages && (d.withPages > 1 ? `${d.withPages} PDFs have no embedded images, so their pages were added instead` : "One PDF has no embedded images, so its pages were added instead"),
        d.empty.length && `No images in ${names(d.empty)}`,
        d.truncated && `Stopped at the ${MAX_IMAGES}-image limit in ${plural(d.truncated, "document")}`,
        d.skipped && `${plural(d.skipped, "EMF/WMF drawing")} skipped, browsers can't open them`,
        d.locked.length && `Password-protected: ${names(d.locked)}`,
        d.failed.length && `Could not read ${names(d.failed)}`,
      ])
      const failed = d.failed.length + d.locked.length
      const show = !found.length && failed ? toast.error : !found.length || failed || d.empty.length ? toast.warning : toast.success
      show(title, { id: this.docToast, description })
    }
  }
}
