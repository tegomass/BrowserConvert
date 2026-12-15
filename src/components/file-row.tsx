import { AlertCircle, ArrowRight, Copy, Download, Loader2, RotateCw, TriangleAlert, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FormatSelect } from "@/components/format-select"
import { FormatTab } from "@/components/format-tab"
import { formatBytes, type FormatId } from "@/lib/formats"
import { outputName, type ImageItem, type Prepared } from "@/lib/use-converter"

interface FileRowProps {
  item: ImageItem
  outputs: FormatId[]
  onOutput: (format: FormatId) => void
  onConvert: () => void
  onRemove: () => void
  /** Background conversion for the current settings; undefined while it's being computed. */
  estimate?: Prepared
  /** Largest byte count in the list: size bars share this scale so their lengths compare across files. */
  scale: number
  /** Set when other images in the list look like the same picture. */
  duplicate?: boolean
}

function sizeChange(from: number, to: number) {
  // Cap at -99% so a big reduction never reads as "-100%".
  const pct = Math.max(-99, Math.round((to / from - 1) * 100))
  return `${pct > 0 ? "+" : pct < 0 ? "−" : "±"}${Math.abs(pct)}%`
}

/** A bar whose length is true to the byte count, on the list's shared scale. */
function SizeBar({ bytes, scale, result }: { bytes: number; scale: number; result?: boolean }) {
  const pct = scale > 0 ? (bytes / scale) * 100 : 0
  return (
    <span className="block w-full max-w-60">
      <span
        className={result ? "block h-1.5 rounded-[2px] bg-foreground transition-[width] duration-300" : "block h-1.5 rounded-[2px] bg-(--bar-original)"}
        // A short floor keeps tiny files reading as a bar, not a stray tick.
        style={{ width: `max(8px, ${pct}%)` }}
      />
    </span>
  )
}

function Sizes({ item, estimate, scale }: { item: ImageItem; estimate?: Prepared; scale: number }) {
  const showResult = item.status === "ready" || item.status === "done"
  const r = estimate?.result
  const resized = r && (r.width !== item.width || r.height !== item.height)
  const notes = r ? [r.quality !== undefined && `quality ${Math.round(r.quality * 100)}%`, resized && `${r.width}×${r.height}`].filter(Boolean) : []

  return (
    <div className="mt-2 flex flex-col gap-1">
      <SizeBar bytes={item.file.size} scale={scale} />
      {showResult && r && <SizeBar bytes={r.blob.size} scale={scale} result />}
      <p className="mt-0.5 font-mono text-xs whitespace-nowrap text-muted-foreground">
        {formatBytes(item.file.size)}
        {showResult && !estimate && (
          <span className="ml-1 inline-flex items-center gap-1">
            → <Loader2 className="size-3 animate-spin" aria-hidden /> estimating
          </span>
        )}
        {showResult && estimate && !r && <span className="ml-1 text-destructive">→ {estimate.error}</span>}
        {showResult && r && (
          <>
            {" → "}
            <span className="font-bold text-foreground">
              {item.status === "done" ? "" : "≈ "}
              {formatBytes(r.blob.size)}
            </span>{" "}
            <span className="text-foreground">{sizeChange(item.file.size, r.blob.size)}</span>
          </>
        )}
      </p>
      {item.width && (
        <p className="font-mono text-[11px] text-muted-foreground">
          {item.width}×{item.height}
          {showResult && notes.length > 0 && ` · ${notes.join(" · ")}`}
        </p>
      )}
      {showResult && r?.overLimit && (
        <p className="mt-0.5 flex items-start gap-1.5 text-xs font-medium">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          Can't reach the size limit. This is the smallest it can get.
        </p>
      )}
    </div>
  )
}

export function FileRow({ item, outputs, onOutput, onConvert, onRemove, estimate, scale, duplicate }: FileRowProps) {
  const { result } = item
  const decodeFailed = item.status === "error" && !item.thumbUrl

  return (
    <li className="grid grid-cols-[3.5rem_1fr_auto] items-start gap-x-4 gap-y-3 border-b border-hairline px-4 py-4 last:border-b-0 sm:grid-cols-[3.5rem_1fr_auto_auto] sm:items-center sm:px-5">
      <div className="relative">
        <div className="checkerboard grid size-14 place-items-center overflow-hidden rounded-md border">
          {item.thumbUrl ? (
            <img src={item.thumbUrl} alt="" className="max-h-full max-w-full object-contain" />
          ) : item.status === "loading" ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Reading file" />
          ) : (
            <AlertCircle className="size-5 text-destructive" aria-hidden />
          )}
        </div>
        {item.status === "done" && (
          <span className="stamp-in absolute -right-2.5 -bottom-1.5 rounded-[4px] border-2 border-stamp bg-card px-1 font-mono text-[10px] leading-tight font-bold tracking-widest text-stamp">
            DONE
          </span>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-[15px] font-semibold" title={item.name}>
            {item.name}
          </p>
          {duplicate && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border px-1.5 font-mono text-[10px] leading-4 font-bold tracking-wider text-muted-foreground uppercase"
              title="Another image in the list looks like the same picture"
            >
              <Copy className="size-3" aria-hidden /> Duplicate
            </span>
          )}
        </div>
        {item.status === "error" ? (
          <p className="mt-1 text-sm text-destructive">{item.error}</p>
        ) : item.status === "loading" ? (
          <p className="mt-1 font-mono text-xs text-muted-foreground">{formatBytes(item.file.size)} · reading…</p>
        ) : (
          <Sizes item={item} estimate={estimate} scale={scale} />
        )}
      </div>

      <Button size="icon-sm" variant="ghost" className="-mt-2 -mr-2 text-muted-foreground max-sm:size-10 sm:order-last sm:m-0" onClick={onRemove} aria-label={`Remove ${item.name}`}>
        <X />
      </Button>

      <div className="col-span-3 flex items-end gap-2 sm:col-span-1">
        {/* Both tabs sit on one folder edge. */}
        <div className="flex items-end gap-2 border-b-[1.5px] border-foreground">
          <FormatTab format={item.inputFormat} title="Detected format" className="h-8 max-sm:h-10" />
          <ArrowRight className="mb-2 size-4 shrink-0 text-muted-foreground max-sm:mb-3" aria-hidden />
          <FormatSelect
          value={item.outputFormat}
          onChange={onOutput}
          formats={outputs}
          disabled={decodeFailed || item.status === "converting"}
          label={`Convert ${item.name} to`}
          />
        </div>
        <div className="ml-auto flex w-32 justify-end self-center sm:ml-3 [&_[data-slot=button]]:max-sm:h-10">
          {(item.status === "loading" || item.status === "converting") && (
            <Button size="sm" variant="outline" disabled className="w-full">
              <Loader2 className="animate-spin" /> {item.status === "loading" ? "Reading" : "Converting"}
            </Button>
          )}
          {item.status === "ready" && (
            <Button size="sm" variant="outline" className="w-full" onClick={onConvert}>
              Convert
            </Button>
          )}
          {item.status === "error" && !decodeFailed && (
            <Button size="sm" variant="outline" className="w-full" onClick={onConvert}>
              <RotateCw /> Retry
            </Button>
          )}
          {item.status === "done" && result && (
            <Button size="sm" className="w-full" asChild>
              <a href={result.url} download={outputName(item)} title={`Download ${outputName(item)}`}>
                <Download /> Download
              </a>
            </Button>
          )}
        </div>
      </div>
    </li>
  )
}
