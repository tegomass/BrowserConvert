import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Slider } from "@/components/ui/slider"
import { formatBytes } from "@/lib/formats"
import type { CompressOptions, FieldInfo, FieldValue, FoundMetadata, Metadata, NumberPosition, StampOptions } from "@/lib/pdf-tools"
import { cn } from "@/lib/utils"
import { ActionButton, Checkbox, Field, FileHeader, FilePicker, Results, Segmented, useTask, type OutputFile } from "./common"

const lib = () => import("@/lib/pdf-tools")
const baseName = (name: string) => name.replace(/\.pdf$/i, "") || "document"

/** Loads something from the chosen PDF (metadata, form fields), reporting errors inline. */
function useLoaded<T>(file: File | null, load: (file: File) => Promise<T>) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    setData(undefined)
    setError(undefined)
    if (!file) return
    let cancelled = false
    load(file).then(
      (d) => !cancelled && setData(d),
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : "Could not read this PDF"),
    )
    return () => {
      cancelled = true
    }
    // `load` is recreated on every render but always does the same thing, so only the file matters.
  }, [file])
  return { data, setData, error }
}

function ColorInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="h-9 w-14 cursor-pointer rounded-md border bg-transparent p-1" />
  )
}

// ---------- watermark & page numbers ----------

const POSITIONS: { value: NumberPosition; label: string }[] = [
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom center" },
  { value: "bottom-right", label: "Bottom right" },
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top center" },
  { value: "top-right", label: "Top right" },
]

const NUMBER_FORMATS = ["{n}", "Page {n}", "Page {n} of {total}", "{n} / {total}"]

export function StampPdf({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const [useWatermark, setUseWatermark] = useState(true)
  const [watermark, setWatermark] = useState({ text: "CONFIDENTIAL", size: 60, opacity: 0.2, color: "#dc2626", diagonal: true })
  const [useNumbers, setUseNumbers] = useState(false)
  const [numbers, setNumbers] = useState<NonNullable<StampOptions["pageNumbers"]>>({ format: "Page {n} of {total}", position: "bottom-center", size: 10, start: 1, color: "#000000" })
  const [results, setResults] = useState<OutputFile[]>([])
  const task = useTask()

  useEffect(() => setResults([]), [file, useWatermark, watermark, useNumbers, numbers])

  if (!file) return <FilePicker title="Choose a PDF to stamp" hint="Add a text watermark, page numbers, or both." onFiles={([f]) => setFile(f)} />

  const run = () =>
    task.run(async () => {
      const { stamp } = await lib()
      const blob = await stamp(file, { watermark: useWatermark ? watermark : undefined, pageNumbers: useNumbers ? numbers : undefined })
      setResults([{ name: `${baseName(file.name)}-stamped.pdf`, blob }])
    })

  const wm = (c: Partial<typeof watermark>) => setWatermark((w) => ({ ...w, ...c }))
  const pn = (c: Partial<typeof numbers>) => setNumbers((n) => ({ ...n, ...c }))

  return (
    <div className="flex flex-col gap-5">
      <FileHeader file={file} onChange={() => setFile(null)} />

      <div className="flex flex-col gap-4 rounded-xl border p-4">
        <Checkbox checked={useWatermark} onChange={setUseWatermark}>
          <span className="font-medium">Watermark</span>
        </Checkbox>
        {useWatermark && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Text" className="sm:col-span-2">
              <Input value={watermark.text} onChange={(e) => wm({ text: e.target.value })} aria-label="Watermark text" />
            </Field>
            <Field label="Size" hint={`${watermark.size} pt`}>
              <Slider min={12} max={150} step={1} value={[watermark.size]} onValueChange={([size]) => wm({ size })} />
            </Field>
            <Field label="Opacity" hint={`${Math.round(watermark.opacity * 100)}%`}>
              <Slider min={5} max={100} step={1} value={[Math.round(watermark.opacity * 100)]} onValueChange={([v]) => wm({ opacity: v / 100 })} />
            </Field>
            <Field label="Color">
              <div className="flex items-center gap-4">
                <ColorInput value={watermark.color} onChange={(color) => wm({ color })} label="Watermark color" />
                <Checkbox checked={watermark.diagonal} onChange={(diagonal) => wm({ diagonal })}>
                  Diagonal
                </Checkbox>
              </div>
            </Field>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4 rounded-xl border p-4">
        <Checkbox checked={useNumbers} onChange={setUseNumbers}>
          <span className="font-medium">Page numbers</span>
        </Checkbox>
        {useNumbers && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Format" hint="{n} = page, {total} = last page" className="sm:col-span-2">
              <Input value={numbers.format} onChange={(e) => pn({ format: e.target.value })} aria-label="Page number format" />
              <div className="flex flex-wrap gap-1.5">
                {NUMBER_FORMATS.map((f) => (
                  <button key={f} type="button" className="rounded-md border px-2 py-0.5 font-mono text-xs hover:bg-accent" onClick={() => pn({ format: f })}>
                    {f}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Position" className="sm:col-span-2">
              <Segmented value={numbers.position} options={POSITIONS} onChange={(position) => pn({ position })} />
            </Field>
            <Field label="Size" hint={`${numbers.size} pt`}>
              <Slider min={6} max={36} step={1} value={[numbers.size]} onValueChange={([size]) => pn({ size })} />
            </Field>
            <Field label="Start at">
              <div className="flex items-center gap-4">
                <Input type="number" min={0} className="w-24" value={numbers.start} onChange={(e) => pn({ start: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} aria-label="First page number" />
                <ColorInput value={numbers.color} onChange={(color) => pn({ color })} label="Page number color" />
              </div>
            </Field>
          </div>
        )}
      </div>

      <Results files={results} />
      <div className="flex justify-end border-t pt-4">
        <ActionButton busy={task.busy} disabled={(!useWatermark || !watermark.text.trim()) && !useNumbers} onClick={run}>
          Apply
        </ActionButton>
      </div>
    </div>
  )
}

// ---------- metadata ----------

const META_FIELDS: { key: keyof Metadata; label: string; hint?: string }[] = [
  { key: "title", label: "Title" },
  { key: "author", label: "Author" },
  { key: "subject", label: "Subject" },
  { key: "keywords", label: "Keywords", hint: "comma-separated" },
  { key: "creator", label: "Creator", hint: "app that made the original" },
  { key: "producer", label: "Producer", hint: "app that wrote the PDF" },
]

export function EditMetadata({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const { data: meta, setData: setMeta, error } = useLoaded(file, async (f) => (await lib()).readMetadata(f))
  const [results, setResults] = useState<OutputFile[]>([])
  const task = useTask()

  useEffect(() => setResults([]), [file, meta])

  if (!file) return <FilePicker title="Choose a PDF to edit its properties" hint="Title, author, subject, keywords and more." onFiles={([f]) => setFile(f)} />

  const run = () =>
    task.run(async () => {
      const { writeMetadata } = await lib()
      setResults([{ name: file.name, blob: await writeMetadata(file, meta!) }])
    })

  return (
    <div className="flex flex-col gap-5">
      <FileHeader file={file} onChange={() => setFile(null)} />
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : !meta ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {META_FIELDS.map(({ key, label, hint }) => (
            <Field key={key} label={label} hint={hint}>
              <Input value={meta[key]} onChange={(e) => setMeta({ ...meta, [key]: e.target.value })} aria-label={label} />
            </Field>
          ))}
        </div>
      )}
      <Results files={results} />
      <div className="flex justify-end border-t pt-4">
        <ActionButton busy={task.busy} disabled={!meta} onClick={run}>
          Save PDF
        </ActionButton>
      </div>
    </div>
  )
}

// ---------- delete metadata ----------

const PROPERTY_LABELS: Record<string, string> = { CreationDate: "Created", ModDate: "Modified" }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function metadataRows(found: FoundMetadata) {
  const rows: { label: string; value: string; code?: boolean }[] = found.properties.map((p) => ({ label: PROPERTY_LABELS[p.name] ?? p.name, value: p.value }))
  if (found.xmp) rows.push({ label: "XMP metadata", value: plural(found.xmp, "hidden block", "hidden blocks") })
  if (found.photos) rows.push({ label: "Photo details", value: `EXIF or similar in ${plural(found.photos, "photo", "photos")}` })
  if (found.appData) rows.push({ label: "App data", value: `Left by editing apps in ${plural(found.appData, "place", "places")}` })
  if (found.leftovers) rows.push({ label: "Earlier saves", value: plural(found.leftovers, "old copy of the metadata", "old copies of the metadata") })
  if (found.oldContent) rows.push({ label: "Old content", value: `Unused form values, text or images in ${plural(found.oldContent, "place", "places")}` })
  if (found.id) rows.push({ label: "Document ID", value: found.id, code: true })
  return rows
}

export function DeleteMetadata({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const { data: found, error } = useLoaded(file, async (f) => (await lib()).findMetadata(f))
  const [results, setResults] = useState<OutputFile[]>([])
  const task = useTask()

  useEffect(() => setResults([]), [file])

  if (!file) return <FilePicker title="Choose a PDF to clean" hint="See the author, dates and hidden details it carries, then delete them all." onFiles={([f]) => setFile(f)} />

  const rows = found && metadataRows(found)
  const run = () =>
    task.run(async () => {
      const { deleteMetadata } = await lib()
      setResults([{ name: `${baseName(file.name)}-clean.pdf`, blob: await deleteMetadata(file) }])
    })

  return (
    <div className="flex flex-col gap-5">
      <FileHeader file={file} onChange={() => setFile(null)} />
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : !rows ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : !rows.length ? (
        <p className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">This PDF has no metadata to delete.</p>
      ) : (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Found in this PDF</h3>
          <dl className="max-h-[32rem] overflow-auto rounded-xl border">
            {rows.map((r, i) => (
              <div key={i} className="grid gap-x-4 border-b border-hairline px-4 py-2.5 text-sm last:border-b-0 sm:grid-cols-[9rem_1fr]">
                <dt className="break-words text-muted-foreground">{r.label}</dt>
                <dd className={cn("min-w-0 break-words", r.code && "font-mono text-xs leading-5 break-all")}>{r.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted-foreground">The pages stay the same. Comments and attachments are not removed.</p>
        </div>
      )}
      <Results files={results} />
      <div className="flex justify-end border-t pt-4">
        <ActionButton busy={task.busy} disabled={!rows?.length} onClick={run}>
          Delete metadata
        </ActionButton>
      </div>
    </div>
  )
}

// ---------- fill forms ----------

export function FillForm({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const { data: fields, error } = useLoaded(file, async (f) => (await lib()).readForm(f))
  const [values, setValues] = useState<Record<string, FieldValue>>({})
  const [flatten, setFlatten] = useState(false)
  const [results, setResults] = useState<OutputFile[]>([])
  const task = useTask()

  useEffect(() => setValues(Object.fromEntries((fields ?? []).map((f) => [f.name, f.value]))), [fields])
  useEffect(() => setResults([]), [file, values, flatten])

  if (!file) return <FilePicker title="Choose a PDF form to fill" hint="Works with PDFs that have fillable fields." onFiles={([f]) => setFile(f)} />

  const run = () =>
    task.run(async () => {
      const { fillForm } = await lib()
      setResults([{ name: `${baseName(file.name)}-filled.pdf`, blob: await fillForm(file, values, flatten) }])
    })

  const set = (name: string, v: FieldValue) => setValues((prev) => ({ ...prev, [name]: v }))

  return (
    <div className="flex flex-col gap-5">
      <FileHeader file={file} detail={fields ? `${fields.length} field${fields.length === 1 ? "" : "s"}` : undefined} onChange={() => setFile(null)} />
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : !fields ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : !fields.length ? (
        <p className="rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">This PDF has no fillable form fields.</p>
      ) : (
        <div className="grid max-h-[32rem] gap-4 overflow-auto pr-1 sm:grid-cols-2">
          {fields.map((f) => (
            <FormField key={f.name} field={f} value={values[f.name] ?? f.value} onChange={(v) => set(f.name, v)} />
          ))}
        </div>
      )}
      {!!fields?.length && (
        <Checkbox checked={flatten} onChange={setFlatten}>
          Flatten the form (fields become plain text and can't be edited again)
        </Checkbox>
      )}
      <Results files={results} />
      <div className="flex justify-end border-t pt-4">
        <ActionButton busy={task.busy} disabled={!fields?.length} onClick={run}>
          Save filled PDF
        </ActionButton>
      </div>
    </div>
  )
}

function FormField({ field, value, onChange }: { field: FieldInfo; value: FieldValue; onChange: (v: FieldValue) => void }) {
  const label = field.name + (field.readOnly ? " (read-only)" : "")
  const select = "h-9 w-full rounded-md border bg-transparent px-2 text-sm disabled:opacity-50"
  switch (field.kind) {
    case "text":
      return (
        <Field label={label} className={field.multiline ? "sm:col-span-2" : ""}>
          {field.multiline ? (
            <textarea
              className="min-h-20 rounded-md border bg-transparent px-3 py-2 text-sm disabled:opacity-50"
              value={String(value)}
              disabled={field.readOnly}
              onChange={(e) => onChange(e.target.value)}
              aria-label={field.name}
            />
          ) : (
            <Input value={String(value)} disabled={field.readOnly} onChange={(e) => onChange(e.target.value)} aria-label={field.name} />
          )}
        </Field>
      )
    case "checkbox":
      return (
        <div className="flex items-end pb-2">
          <Checkbox checked={Boolean(value)} onChange={(v) => !field.readOnly && onChange(v)}>
            {label}
          </Checkbox>
        </div>
      )
    case "choice":
      return (
        <Field label={label}>
          <select className={select} value={String(value)} disabled={field.readOnly} onChange={(e) => onChange(e.target.value)} aria-label={field.name}>
            <option value="">—</option>
            {field.options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </Field>
      )
    case "list":
      return (
        <Field label={label} hint="Ctrl+click for several">
          <select
            multiple
            className={`${select} h-24`}
            value={value as string[]}
            disabled={field.readOnly}
            onChange={(e) => onChange([...e.target.selectedOptions].map((o) => o.value))}
            aria-label={field.name}
          >
            {field.options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </Field>
      )
  }
}

// ---------- compress ----------

type Level = "strong" | "balanced" | "light"

const LEVELS: Record<Level, { label: string; hint: string; opts: CompressOptions }> = {
  strong: { label: "Strong", hint: "Smallest file. Images down to 1200 px at 50% quality: fine on screen, soft in print.", opts: { quality: 0.5, maxSide: 1200 } },
  balanced: { label: "Balanced", hint: "Images down to 2000 px at 70% quality. Good for sharing and most printing.", opts: { quality: 0.7, maxSide: 2000 } },
  light: { label: "Light", hint: "Keeps image sizes, re-encodes at 85% quality. Best quality, smaller savings.", opts: { quality: 0.85, maxSide: null } },
}

export function CompressPdf({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null)
  const [level, setLevel] = useState<Level>("balanced")
  const [results, setResults] = useState<OutputFile[]>([])
  const [note, setNote] = useState<string>()
  const task = useTask()

  useEffect(() => {
    setResults([])
    setNote(undefined)
  }, [file, level])

  if (!file) return <FilePicker title="Choose a PDF to compress" hint="Shrinks the photos and scans inside. Text stays sharp." onFiles={([f]) => setFile(f)} />

  const run = () =>
    task.run(async () => {
      const { compress } = await lib()
      const r = await compress(file, LEVELS[level].opts, (done, total) => task.setProgress(`Compressing image ${Math.min(done + 1, total)} of ${total}…`))
      if (r.unchanged) {
        setNote(undefined)
        setResults([])
        throw new Error("Couldn't make this PDF smaller: it's mostly text or already optimized")
      }
      const saved = Math.round((1 - r.after / r.before) * 100)
      setNote(`${formatBytes(r.before)} → ${formatBytes(r.after)} (−${saved}%), ${r.images} image${r.images === 1 ? "" : "s"} re-encoded`)
      setResults([{ name: `${baseName(file.name)}-compressed.pdf`, blob: r.blob }])
    })

  return (
    <div className="flex flex-col gap-5">
      <FileHeader file={file} onChange={() => setFile(null)} />
      <Field label="Compression">
        <Segmented value={level} options={(Object.keys(LEVELS) as Level[]).map((value) => ({ value, label: LEVELS[value].label }))} onChange={setLevel} />
        <p className="text-xs text-muted-foreground">{LEVELS[level].hint}</p>
      </Field>
      <Results files={results} note={note} />
      <div className="flex justify-end border-t pt-4">
        <ActionButton busy={task.busy} progress={task.progress} onClick={run}>
          Compress PDF
        </ActionButton>
      </div>
    </div>
  )
}
