import { AlertCircle, ArrowRight, Download, Loader2, RotateCw, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FormatSelect } from "@/components/format-select"
import { FORMATS, formatBytes, type FormatId } from "@/lib/formats"
import { outputName, type ImageItem, type Prepared } from "@/lib/use-converter"

interface FileRowProps {
  item: ImageItem
  outputs: FormatId[]
  onOutput: (format: FormatId) => void
  onConvert: () => void
  onRemove: () => void
  /** Background conversion for the current settings; undefined while it's being computed. */
  estimate?: Prepared
}

function sizeChange(from: number, to: number) {
  // Cap at -99% so a big reduction never reads as "-100%".
  const pct = Math.max(-99, Math.round((to / from - 1) * 100))
  return `${pct > 0 ? "+" : ""}${pct}%`
}

function EstimateText({ item, estimate }: { item: ImageItem; estimate?: Prepared }) {
  if (!estimate) {
    return (
      <span className="ml-1 inline-flex items-center gap-1">
        → <Loader2 className="size-3 animate-spin" /> estimating…
      </span>
    )
  }
  if (!estimate.result) return <span className="ml-1 text-destructive">→ {estimate.error}</span>

  const r = estimate.result
  const resized = r.width !== item.width || r.height !== item.height
  const notes = [r.quality !== undefined && `quality ${Math.round(r.quality * 100)}%`, resized && `${r.width}×${r.height}`].filter(Boolean)
  return (
    <>
      {" "}→{" "}
      <span className="font-medium text-foreground">
        {item.status === "done" ? "" : "≈ "}
        {formatBytes(r.blob.size)}
      </span>{" "}
      ({sizeChange(item.file.size, r.blob.size)}){notes.length > 0 && ` · ${notes.join(" · ")}`}
      {r.overLimit && <span className="block text-amber-600 dark:text-amber-400">Can't reach the size limit — this is the smallest we could make it.</span>}
    </>
  )
}

export function FileRow({ item, outputs, onOutput, onConvert, onRemove, estimate }: FileRowProps) {
  const { result } = item
  const decodeFailed = item.status === "error" && !item.thumbUrl

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="checkerboard grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border">
          {item.thumbUrl ? (
            <img src={item.thumbUrl} alt="" className="max-h-full max-w-full object-contain" />
          ) : item.status === "loading" ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          ) : (
            <AlertCircle className="size-5 text-destructive" />
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium" title={item.name}>
            {item.name}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatBytes(item.file.size)}
            {item.width && ` · ${item.width}×${item.height}`}
            {(item.status === "ready" || item.status === "done") && <EstimateText item={item} estimate={estimate} />}
          </p>
          {item.status === "error" && <p className="text-xs text-destructive">{item.error}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary" className="w-14 justify-center font-semibold" title="Detected format">
          {item.inputFormat ? FORMATS[item.inputFormat].label : "?"}
        </Badge>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
        <FormatSelect
          value={item.outputFormat}
          onChange={onOutput}
          formats={outputs}
          disabled={decodeFailed || item.status === "converting"}
        />

        <div className="flex w-full items-center justify-end gap-1 sm:ml-2 sm:w-36">
          {item.status === "converting" && (
            <Button size="sm" disabled className="flex-1">
              <Loader2 className="animate-spin" /> Converting
            </Button>
          )}
          {item.status === "ready" && (
            <Button size="sm" variant="outline" className="flex-1" onClick={onConvert}>
              Convert
            </Button>
          )}
          {item.status === "error" && !decodeFailed && (
            <Button size="sm" variant="outline" className="flex-1" onClick={onConvert}>
              <RotateCw /> Retry
            </Button>
          )}
          {item.status === "done" && result && (
            <Button size="sm" className="flex-1" asChild>
              <a href={result.url} download={outputName(item)} title={`Download ${outputName(item)}`}>
                <Download /> {formatBytes(result.blob.size)}
              </a>
            </Button>
          )}
          <Button size="icon" variant="ghost" className="size-8 shrink-0" onClick={onRemove} aria-label="Remove">
            <X />
          </Button>
        </div>
      </div>
    </div>
  )
}
