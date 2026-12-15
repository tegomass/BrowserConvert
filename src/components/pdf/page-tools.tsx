import { useEffect, useState } from "react"
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, FileText, Loader2, RotateCcw, RotateCw, Trash2, Undo2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MAX_IMAGES } from "@/lib/extract-utils"
import { formatBytes } from "@/lib/formats"
import { parseRanges } from "@/lib/page-ranges"
import { ActionButton, Field, FileHeader, FilePicker, PageThumb, Results, Segmented, usePdfThumbs, useTask, type OutputFile } from "./common"

const lib = () => import("@/lib/pdf-tools")
const baseName = (name: string) => name.replace(/\.pdf$/i, "") || "document"
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** Moves the item at `from` to position `to`. */
function move<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

// ---------- PDF to images ----------

const DPI_OPTIONS = [
  { value: 72, label: "72 DPI · screen" },
  { value: 150, label: "150 DPI · standard" },
  { value: 300, label: "300 DPI · print" },
]

export function PdfToImages({ initialFile, onImages, onExtract }: { initialFile?: File; onImages: (files: File[]) => void; onExtract: (file: File) => void }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const { count, error } = usePdfThumbs(file, false)
  const [dpi, setDpi] = useState(150)
  const [scope, setScope] = useState<"all" | "range">("all")
  const [range, setRange] = useState("")
  const task = useTask()

  if (!file) return <FilePicker title="Choose a PDF to turn into images" hint="Each page becomes a PNG you can then convert to JPG, WEBP and more." onFiles={([f]) => setFile(f)} />

  const render = () =>
    task.run(async () => {
      if (!count) return
      const pages = scope === "all" ? Array.from({ length: count }, (_, i) => i + 1) : parseRanges(range, count).flat().map((i) => i + 1)
      if (pages.length > MAX_IMAGES) throw new Error(`That's ${pages.length} pages: pick at most ${MAX_IMAGES} at a time`)
      const { renderPdfPages } = await import("@/lib/pdf")
      const files = await renderPdfPages(file, pages, dpi, (done, total) => task.setProgress(`Rendering page ${Math.min(done + 1, total)} of ${total}…`))
      onImages(files)
      toast.success(`Added ${plural(files.length, "page")} to the image converter`)
    })

  return (
    <div className="flex flex-col gap-5">
      <FileHeader file={file} detail={error ?? (count === undefined ? "Reading…" : plural(count, "page"))} onChange={() => setFile(null)} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Resolution">
          <Segmented value={dpi} options={DPI_OPTIONS} onChange={setDpi} />
        </Field>
        <Field label="Pages">
          <Segmented value={scope} options={[{ value: "all", label: "All pages" }, { value: "range", label: "Choose pages" }]} onChange={setScope} />
          {scope === "range" && <Input value={range} onChange={(e) => setRange(e.target.value)} placeholder="e.g. 1-3, 5, 8-" aria-label="Pages to render" />}
        </Field>
      </div>
      <div className="flex flex-col-reverse items-center gap-3 border-t pt-4 sm:flex-row sm:justify-end">
        <Button variant="link" className="sm:mr-auto" onClick={() => onExtract(file)}>
          Extract the embedded pictures instead
        </Button>
        <ActionButton busy={task.busy} progress={task.progress} disabled={!count || !!error} onClick={render}>
          Convert pages to images
        </ActionButton>
      </div>
    </div>
  )
}

// ---------- merge ----------

interface MergeItem {
  id: string
  file: File
  pages?: number
  error?: string
}

export function MergePdfs() {
  const [items, setItems] = useState<MergeItem[]>([])
  const [results, setResults] = useState<OutputFile[]>([])
  const task = useTask()

  useEffect(() => setResults([]), [items])

  const add = async (files: File[]) => {
    const fresh = files.map((file) => ({ id: crypto.randomUUID(), file }))
    setItems((prev) => [...prev, ...fresh])
    const { pageCount } = await lib()
    for (const item of fresh) {
      const update = await pageCount(item.file).then(
        (pages) => ({ pages }),
        (e: unknown) => ({ error: e instanceof Error ? e.message : "Unreadable PDF" }),
      )
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, ...update } : it)))
    }
  }

  const valid = items.filter((it) => it.pages)
  const totalPages = valid.reduce((n, it) => n + it.pages!, 0)

  const run = () =>
    task.run(async () => {
      const { merge } = await lib()
      const blob = await merge(valid.map((it) => it.file))
      setResults([{ name: `${baseName(valid[0].file.name)}-merged.pdf`, blob }])
    })

  if (!items.length) return <FilePicker multiple title="Choose the PDFs to merge" hint="Add two or more files, then put them in order." onFiles={add} />

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {items.map((it, i) => (
          <div key={it.id} className="flex items-center gap-3 rounded-xl border bg-card p-3">
            <span className="w-6 text-center text-sm font-medium text-muted-foreground">{i + 1}</span>
            <FileText className="size-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{it.file.name}</p>
              <p className={it.error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                {formatBytes(it.file.size)} · {it.error ?? (it.pages === undefined ? "Reading…" : plural(it.pages, "page"))}
              </p>
            </div>
            <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => setItems((l) => move(l, i, i - 1))}>
              <ArrowUp />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Move down" disabled={i === items.length - 1} onClick={() => setItems((l) => move(l, i, i + 1))}>
              <ArrowDown />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Remove" onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}>
              <X />
            </Button>
          </div>
        ))}
      </div>
      <FilePicker compact multiple title="Add more PDFs" onFiles={add} />
      <Results files={results} />
      <div className="flex flex-col-reverse items-center gap-3 border-t pt-4 sm:flex-row sm:justify-end">
        <p className="text-sm text-muted-foreground sm:mr-auto">
          {plural(valid.length, "file")} · {plural(totalPages, "page")}
        </p>
        <ActionButton busy={task.busy} disabled={valid.length < 2 || items.some((it) => !it.pages && !it.error)} onClick={run}>
          Merge PDFs
        </ActionButton>
      </div>
    </div>
  )
}

// ---------- split ----------

type SplitMode = "extract" | "ranges" | "every"

const SPLIT_MODES: { value: SplitMode; label: string }[] = [
  { value: "extract", label: "Extract pages into one PDF" },
  { value: "ranges", label: "One PDF per range" },
  { value: "every", label: "One PDF per page" },
]

export function SplitPdf({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const { count, thumbs, error } = usePdfThumbs(file)
  const [mode, setMode] = useState<SplitMode>("extract")
  const [range, setRange] = useState("")
  const [results, setResults] = useState<OutputFile[]>([])
  const task = useTask()

  useEffect(() => setResults([]), [file, mode, range])

  if (!file) return <FilePicker title="Choose a PDF to split" hint="Pull out some pages, or cut it into several files." onFiles={([f]) => setFile(f)} />

  const selected = new Set<number>()
  if (mode !== "every" && count) {
    try {
      parseRanges(range, count).flat().forEach((i) => selected.add(i))
    } catch {
      // Shown when the user runs the split.
    }
  }

  // Clicking a page adds it to the range text, or removes it if it's listed on its own.
  const togglePage = (i: number) => {
    if (mode === "every") return
    const parts = range.split(",").map((s) => s.trim()).filter(Boolean)
    const page = String(i + 1)
    setRange(parts.includes(page) ? parts.filter((p) => p !== page).join(", ") : [...parts, page].join(", "))
  }

  const run = () =>
    task.run(async () => {
      const { split } = await lib()
      setResults(await split(file, mode, range))
    })

  return (
    <div className="flex flex-col gap-5">
      <FileHeader file={file} detail={error ?? (count === undefined ? "Reading…" : plural(count, "page"))} onChange={() => setFile(null)} />
      <Field label="How to split">
        <Segmented value={mode} options={SPLIT_MODES} onChange={setMode} />
      </Field>
      {mode !== "every" && (
        <Field label="Pages" hint={mode === "ranges" ? "each range becomes its own file" : "click pages below or type ranges"}>
          <Input value={range} onChange={(e) => setRange(e.target.value)} placeholder="e.g. 1-3, 5, 8-" aria-label="Page ranges" />
        </Field>
      )}
      {count !== undefined && (
        <div className="grid max-h-[28rem] grid-cols-3 gap-2 overflow-auto sm:grid-cols-6">
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" onClick={() => togglePage(i)} className="text-left" aria-pressed={selected.has(i)}>
              <PageThumb src={thumbs[i]} label={`Page ${i + 1}`} className={selected.has(i) ? "border-primary bg-primary/10 ring-2 ring-primary/40" : ""} />
            </button>
          ))}
        </div>
      )}
      <Results files={results} zipName={`${baseName(file.name)}-split.zip`} />
      <div className="flex justify-end border-t pt-4">
        <ActionButton busy={task.busy} disabled={!count || (mode !== "every" && !range.trim())} onClick={run}>
          Split PDF
        </ActionButton>
      </div>
    </div>
  )
}

// ---------- organize (reorder, rotate, delete) ----------

interface OrgPage {
  /** 0-based index in the source file. */
  index: number
  rotation: number
}

const initialPages = (count: number): OrgPage[] => Array.from({ length: count }, (_, index) => ({ index, rotation: 0 }))

export function OrganizePdf({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const { count, thumbs, error } = usePdfThumbs(file)
  const [pages, setPages] = useState<OrgPage[]>([])
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [results, setResults] = useState<OutputFile[]>([])
  const task = useTask()

  useEffect(() => setPages(count ? initialPages(count) : []), [count])
  useEffect(() => setResults([]), [pages])

  if (!file) return <FilePicker title="Choose a PDF to organize" hint="Reorder, rotate and delete pages." onFiles={([f]) => setFile(f)} />

  const rotate = (i: number, by: number) => setPages((l) => l.map((p, j) => (j === i ? { ...p, rotation: (p.rotation + by + 360) % 360 } : p)))
  const rotateAll = (by: number) => setPages((l) => l.map((p) => ({ ...p, rotation: (p.rotation + by + 360) % 360 })))
  const changed = count !== undefined && JSON.stringify(pages) !== JSON.stringify(initialPages(count))

  const run = () =>
    task.run(async () => {
      const { assemble } = await lib()
      const blob = await assemble([file], pages.map((p) => ({ source: 0, ...p })))
      setResults([{ name: `${baseName(file.name)}-organized.pdf`, blob }])
    })

  return (
    <div className="flex flex-col gap-4">
      <FileHeader file={file} detail={error ?? (count === undefined ? "Reading…" : `${plural(pages.length, "page")} of ${count}`)} onChange={() => setFile(null)} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm text-muted-foreground">Drag pages to reorder them.</span>
        <Button variant="outline" size="sm" onClick={() => rotateAll(-90)}>
          <RotateCcw /> Rotate all left
        </Button>
        <Button variant="outline" size="sm" onClick={() => rotateAll(90)}>
          <RotateCw /> Rotate all right
        </Button>
        <Button variant="ghost" size="sm" disabled={!changed} onClick={() => count && setPages(initialPages(count))}>
          <Undo2 /> Reset
        </Button>
      </div>
      {count === undefined && !error ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : (
        <div className="grid max-h-[32rem] grid-cols-2 gap-2 overflow-auto sm:grid-cols-5">
          {pages.map((p, i) => (
            <div
              key={`${p.index}`}
              draggable
              onDragStart={(e) => {
                setDragFrom(i)
                e.dataTransfer.effectAllowed = "move"
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (dragFrom !== null) setPages((l) => move(l, dragFrom, i))
                setDragFrom(null)
              }}
              onDragEnd={() => setDragFrom(null)}
              className={dragFrom === i ? "cursor-grabbing opacity-40" : "cursor-grab"}
            >
              <PageThumb src={thumbs[p.index]} rotation={p.rotation} label={`Page ${p.index + 1}`}>
                <div className="flex gap-0.5">
                  <Button variant="ghost" size="icon-xs" aria-label="Move earlier" disabled={i === 0} onClick={() => setPages((l) => move(l, i, i - 1))}>
                    <ChevronLeft />
                  </Button>
                  <Button variant="ghost" size="icon-xs" aria-label="Rotate left" onClick={() => rotate(i, -90)}>
                    <RotateCcw />
                  </Button>
                  <Button variant="ghost" size="icon-xs" aria-label="Rotate right" onClick={() => rotate(i, 90)}>
                    <RotateCw />
                  </Button>
                  <Button variant="ghost" size="icon-xs" aria-label="Delete page" onClick={() => setPages((l) => l.filter((_, j) => j !== i))}>
                    <Trash2 />
                  </Button>
                  <Button variant="ghost" size="icon-xs" aria-label="Move later" disabled={i === pages.length - 1} onClick={() => setPages((l) => move(l, i, i + 1))}>
                    <ChevronRight />
                  </Button>
                </div>
              </PageThumb>
            </div>
          ))}
        </div>
      )}
      <Results files={results} />
      <div className="flex justify-end border-t pt-4">
        <ActionButton busy={task.busy} disabled={!pages.length || !changed} onClick={run}>
          Save PDF
        </ActionButton>
      </div>
    </div>
  )
}
