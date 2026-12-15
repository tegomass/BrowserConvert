import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { Archive, Download, FileText, Loader2, RefreshCw, Upload } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { usePageDrop } from "@/components/page-drop"
import { downloadBlob, zipFiles } from "@/lib/download"
import { formatBytes } from "@/lib/formats"
import type { OutputFile } from "@/lib/pdf-tools"
import { cn } from "@/lib/utils"

export type { OutputFile }

export const PDF_ACCEPT = ".pdf,application/pdf"

const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name)

interface FilePickerProps {
  onFiles: (files: File[]) => void
  multiple?: boolean
  /** Defaults to PDF files. */
  accept?: string
  filter?: (file: File) => boolean
  title: string
  hint?: string
  compact?: boolean
}

/** Drop area with a file button, for PDFs by default. Files dropped anywhere on the page land here too. */
export function FilePicker({ onFiles, multiple, accept = PDF_ACCEPT, filter = isPdf, title, hint, compact }: FilePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const pdfs = accept === PDF_ACCEPT

  const take = (list: Iterable<File>) => {
    const files = [...list].filter(filter)
    if (!files.length) {
      toast.error(pdfs ? "Please choose PDF files" : "None of these files are supported here")
      return
    }
    onFiles(multiple ? files : files.slice(0, 1))
  }

  usePageDrop(take, pdfs ? (multiple ? "Drop PDFs to add them" : "Drop a PDF to open it") : "Drop images to add them", title)

  return (
    <div
      className={cn(
        "relative rounded-xl border-[1.5px] border-dashed border-input bg-tray transition-colors hover:border-foreground/60",
        compact ? "p-4" : "px-6 py-8 sm:py-10",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          take(e.target.files ?? [])
          e.target.value = ""
        }}
      />
      {compact ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="mr-auto text-sm font-semibold">{title}</p>
          <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
            <Upload /> Add files
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center">
          <p className="text-xl font-bold tracking-tight text-balance">{title}</p>
          {hint && <p className="mt-1.5 max-w-[46ch] text-sm text-pretty text-muted-foreground">{hint}</p>}
          <Button size="lg" className="mt-6 h-12 px-6 text-base max-sm:w-full" onClick={() => inputRef.current?.click()}>
            <Upload className="size-5" /> {multiple ? "Choose files" : "Choose file"}
          </Button>
          <p className="mt-4 text-sm text-muted-foreground max-sm:hidden">or drop {multiple ? "them" : "it"} anywhere on the page</p>
        </div>
      )}
    </div>
  )
}

/** Restarts the current PDF tool with another file; provided by PdfTools. */
export const ReplaceFileContext = createContext<((file: File) => void) | null>(null)

/** The chosen file, with a button to pick another. Dropping a PDF anywhere on the page replaces it. */
export function FileHeader({ file, detail, onChange }: { file: File; detail?: string; onChange: () => void }) {
  const replace = useContext(ReplaceFileContext)
  usePageDrop(
    (files) => {
      const pdf = files.find(isPdf)
      if (pdf) replace?.(pdf)
      else toast.error("Please drop a PDF")
    },
    "Drop a PDF to replace this one",
    `${file.name} will be swapped for the file you drop.`,
    !!replace,
  )

  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
      <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
        <FileText className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{file.name}</p>
        <p className="text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
          {detail && ` · ${detail}`}
        </p>
      </div>
      <Button variant="ghost" size="sm" onClick={onChange}>
        <RefreshCw /> Change
      </Button>
    </div>
  )
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className={cn("text-xs text-muted-foreground", /^[\d.,%\s–-]+(pt|px|%)?$/.test(hint) && "font-mono tabular-nums")}>{hint}</span>}
      </div>
      {children}
    </div>
  )
}

/** A row of toggle buttons for picking one value. */
export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Button key={String(o.value)} size="sm" variant={o.value === value ? "default" : "outline"} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </Button>
      ))}
    </div>
  )
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  )
}


/** Download buttons for a tool's output, plus a ZIP button when there are several files. */
export function Results({ files, note, zipName = "files.zip" }: { files: OutputFile[]; note?: React.ReactNode; zipName?: string }) {
  const [zipping, setZipping] = useState(false)
  if (!files.length) return null
  const total = files.reduce((n, f) => n + f.blob.size, 0)

  const downloadZip = async () => {
    setZipping(true)
    try {
      downloadBlob(await zipFiles(files), zipName)
    } catch {
      toast.error("Could not create the ZIP archive")
    } finally {
      setZipping(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-muted p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">
          {files.length === 1 ? "Ready" : `${files.length} files ready`} · <span className="font-mono tabular-nums">{formatBytes(total)}</span>
        </p>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
        {files.length > 1 && (
          <Button className="ml-auto" size="sm" onClick={downloadZip} disabled={zipping}>
            {zipping ? <Loader2 className="animate-spin" /> : <Archive />} Download all as ZIP
          </Button>
        )}
      </div>
      <div className="flex max-h-64 flex-col gap-1.5 overflow-auto">
        {files.map((f, i) => (
          <div key={i} className="flex items-center gap-2 rounded-lg bg-card px-3 py-2">
            <FileText className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-sm">{f.name}</span>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">{formatBytes(f.blob.size)}</span>
            <Button size="sm" variant={files.length === 1 ? "default" : "outline"} onClick={() => downloadBlob(f.blob, f.name)}>
              <Download /> Download
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Runs an async action with a busy flag and an error toast. */
export function useTask() {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string>()
  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true)
    try {
      await action()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong")
    } finally {
      setBusy(false)
      setProgress(undefined)
    }
  }, [])
  return { busy, progress, setProgress, run }
}

export function ActionButton({ busy, progress, disabled, onClick, children }: { busy: boolean; progress?: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button size="lg" className="min-w-44" onClick={onClick} disabled={busy || disabled}>
      {busy && <Loader2 className="animate-spin" />}
      {busy && progress ? progress : children}
    </Button>
  )
}

const THUMB_SIDE = 220
const MAX_THUMBS = 500

/** Page count and (unless render is false) page thumbnails of a PDF, rendered one by one in the background. */
export function usePdfThumbs(file: File | null, render = true) {
  const [count, setCount] = useState<number>()
  const [thumbs, setThumbs] = useState<string[]>([])
  const [error, setError] = useState<string>()

  useEffect(() => {
    setCount(undefined)
    setThumbs([])
    setError(undefined)
    if (!file) return
    let cancelled = false
    const urls: string[] = []
    ;(async () => {
      const { openPdf, renderPage } = await import("@/lib/pdf")
      let opened: Awaited<ReturnType<typeof openPdf>> | undefined
      try {
        opened = await openPdf(file)
        if (cancelled) return
        setCount(opened.doc.numPages)
        for (let p = 1; render && p <= Math.min(opened.doc.numPages, MAX_THUMBS) && !cancelled; p++) {
          const canvas = await renderPage(opened.doc, p, { maxSide: THUMB_SIDE })
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8))
          if (!blob || cancelled) break
          const url = URL.createObjectURL(blob)
          urls.push(url)
          setThumbs((t) => [...t, url])
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not read this PDF")
      } finally {
        await opened?.close()
      }
    })()
    return () => {
      cancelled = true
      urls.forEach(URL.revokeObjectURL)
    }
  }, [file, render])

  return { count, thumbs, error }
}

export function PageThumb({ src, rotation = 0, label, className, children }: { src?: string; rotation?: number; label: string; className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("group relative flex flex-col items-center gap-1.5 rounded-lg border bg-card p-2", className)}>
      {/* A fixed square (matching max-h-36) so a rotated page still fits. */}
      <div className="grid size-36 max-w-full place-items-center overflow-hidden">
        {src ? (
          <img src={src} alt={label} draggable={false} className="max-h-36 max-w-full border transition-transform" style={{ transform: `rotate(${rotation}deg)` }} />
        ) : (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        )}
      </div>
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}
