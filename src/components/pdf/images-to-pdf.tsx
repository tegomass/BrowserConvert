import { useEffect, useState } from "react"
import { ArrowDown, ArrowUp, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { decode } from "@/lib/convert"
import { detectFormat, DOCUMENT_FORMATS, formatBytes } from "@/lib/formats"
import type { ImagesToPdfOptions, Orientation, PageSize } from "@/lib/pdf-tools"
import { ActionButton, Field, FilePicker, Results, Segmented, useTask, type OutputFile } from "./common"

const IMAGE_ACCEPT = "image/*,.heic,.heif,.ico,.cur,.tif,.tiff,.avif"
const IMAGE_EXT = /\.(jpe?g|jfif|png|apng|webp|gif|bmp|dib|ico|cur|tiff?|avif|svg|heic|heif)$/i
const isImage = (f: File) => f.type.startsWith("image/") || IMAGE_EXT.test(f.name)

interface Item {
  id: string
  file: File
  canvas?: HTMLCanvasElement
  thumb?: string
  error?: string
}

function thumbnail(canvas: HTMLCanvasElement) {
  const ratio = Math.min(1, 96 / Math.max(canvas.width, canvas.height))
  const t = document.createElement("canvas")
  t.width = Math.max(1, Math.round(canvas.width * ratio))
  t.height = Math.max(1, Math.round(canvas.height * ratio))
  t.getContext("2d")!.drawImage(canvas, 0, 0, t.width, t.height)
  return t.toDataURL("image/jpeg", 0.8)
}

const MARGINS = [
  { value: 0, label: "None" },
  { value: 18, label: "Small" },
  { value: 36, label: "Large" },
]

export function ImagesToPdf() {
  const [items, setItems] = useState<Item[]>([])
  const [opts, setOpts] = useState<ImagesToPdfOptions>({ pageSize: "a4", orientation: "auto", margin: 18, quality: 0.9 })
  const [results, setResults] = useState<OutputFile[]>([])
  const task = useTask()

  useEffect(() => setResults([]), [items, opts])

  const add = async (files: File[]) => {
    const fresh: Item[] = files.map((file) => ({ id: crypto.randomUUID(), file }))
    setItems((prev) => [...prev, ...fresh])
    // Decode one at a time: HEIC and large photos are heavy.
    for (const item of fresh) {
      let update: Partial<Item>
      try {
        const format = await detectFormat(item.file)
        if (format && DOCUMENT_FORMATS.includes(format)) throw new Error("Not an image")
        const canvas = await decode(item.file, format)
        update = { canvas, thumb: thumbnail(canvas) }
      } catch (e) {
        update = { error: e instanceof Error ? e.message : "Unsupported image" }
      }
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, ...update } : it)))
    }
  }

  const move = (i: number, by: number) =>
    setItems((l) => {
      const j = i + by
      if (j < 0 || j >= l.length) return l
      const next = [...l]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  const ready = items.filter((it) => it.canvas)
  const loading = items.some((it) => !it.canvas && !it.error)
  const set = (changes: Partial<ImagesToPdfOptions>) => setOpts((o) => ({ ...o, ...changes }))

  const run = () =>
    task.run(async () => {
      const { imagesToPdf } = await import("@/lib/pdf-tools")
      const blob = await imagesToPdf(ready.map((it) => it.canvas!), opts)
      const name = ready.length === 1 ? ready[0].file.name.replace(/\.[^.]+$/, "") : "images"
      setResults([{ name: `${name}.pdf`, blob }])
    })

  if (!items.length)
    return <FilePicker multiple accept={IMAGE_ACCEPT} filter={isImage} title="Choose images to put in a PDF" hint="JPG, PNG, WEBP, HEIC, TIFF and more. Each image becomes one page." onFiles={add} />

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        {items.map((it, i) => (
          <div key={it.id} className="flex items-center gap-3 rounded-xl border bg-card p-2.5">
            <span className="w-6 text-center text-sm font-medium text-muted-foreground">{i + 1}</span>
            <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
              {it.thumb ? <img src={it.thumb} alt="" className="max-h-full max-w-full" /> : !it.error && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{it.file.name}</p>
              <p className={it.error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                {it.error ?? `${formatBytes(it.file.size)}${it.canvas ? ` · ${it.canvas.width}×${it.canvas.height}` : ""}`}
              </p>
            </div>
            <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Remove" onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}>
              <X />
            </Button>
          </div>
        ))}
      </div>
      <FilePicker compact multiple accept={IMAGE_ACCEPT} filter={isImage} title="Add more images" onFiles={add} />

      <div className="grid gap-5 rounded-xl border bg-muted/40 p-4 sm:grid-cols-2">
        <Field label="Page size">
          <Segmented<PageSize>
            value={opts.pageSize}
            options={[
              { value: "a4", label: "A4" },
              { value: "letter", label: "Letter" },
              { value: "fit", label: "Same as image" },
            ]}
            onChange={(pageSize) => set({ pageSize })}
          />
        </Field>
        {opts.pageSize !== "fit" && (
          <Field label="Orientation">
            <Segmented<Orientation>
              value={opts.orientation}
              options={[
                { value: "auto", label: "Auto" },
                { value: "portrait", label: "Portrait" },
                { value: "landscape", label: "Landscape" },
              ]}
              onChange={(orientation) => set({ orientation })}
            />
          </Field>
        )}
        <Field label="Margin">
          <Segmented value={opts.margin} options={MARGINS} onChange={(margin) => set({ margin })} />
        </Field>
        <Field label="Image quality" hint={`${Math.round(opts.quality * 100)}%`}>
          <Slider min={30} max={100} step={1} value={[Math.round(opts.quality * 100)]} onValueChange={([v]) => set({ quality: v / 100 })} />
          <p className="text-xs text-muted-foreground">Images with transparency are kept lossless.</p>
        </Field>
      </div>

      <Results files={results} />
      <div className="flex justify-end border-t pt-4">
        <ActionButton busy={task.busy} disabled={!ready.length || loading} onClick={run}>
          Create PDF ({ready.length} page{ready.length === 1 ? "" : "s"})
        </ActionButton>
      </div>
    </div>
  )
}
