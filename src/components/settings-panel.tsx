import { useState } from "react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ICO_SIZES, SVG_COLORS, type ConvertOptions, type SizeUnit, type SvgMode } from "@/lib/convert"
import { FORMATS, type FormatId } from "@/lib/formats"

interface SettingsPanelProps {
  options: ConvertOptions
  onChange: (changes: Partial<ConvertOptions>) => void
  /** Output formats currently in the queue, so only relevant settings are shown. */
  targets: Set<FormatId>
}

const SCALES = [1, 0.75, 0.5, 0.25]

export function SettingsPanel({ options, onChange, targets }: SettingsPanelProps) {
  // Keep the raw text so partial input like "0." isn't wiped out while typing.
  const [maxSizeText, setMaxSizeText] = useState(options.maxSize?.toString() ?? "")
  const targetList = [...targets]
  // Embedded SVGs use JPEG inside for photos, so quality matters there too.
  const hasLossy = targetList.some((f) => FORMATS[f].lossy) || (targets.has("svg") && options.svgMode === "embed")
  const hasOpaque = targetList.some((f) => !FORMATS[f].alpha)
  const hasIco = targets.has("ico")
  const hasSvg = targets.has("svg")
  const unlimited = [hasIco && "ICO", hasSvg && "SVG"].filter(Boolean).join(" and ")
  const hasRaster = targetList.some((f) => f !== "ico")

  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {hasRaster && (
        <Field label="Max file size" hint="optional">
          <div className="flex gap-2">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              placeholder="No limit"
              value={maxSizeText}
              onChange={(e) => {
                setMaxSizeText(e.target.value)
                const value = parseFloat(e.target.value)
                onChange({ maxSize: Number.isFinite(value) && value > 0 ? value : null })
              }}
              aria-label="Max file size"
            />
            <Select value={options.maxSizeUnit} onValueChange={(v) => onChange({ maxSizeUnit: v as SizeUnit })}>
              <SelectTrigger className="w-20 shrink-0" aria-label="Size unit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="KB">KB</SelectItem>
                <SelectItem value="MB">MB</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">
            Lowers quality first (JPG, WEBP, AVIF), then dimensions. PNG, GIF, BMP and TIFF are resized.
            {unlimited && ` Not applied to ${unlimited}.`}
          </p>
        </Field>
      )}

      {hasLossy && (
        <Field label="Quality" hint={`${Math.round(options.quality * 100)}%`}>
          <Slider
            min={10}
            max={100}
            step={1}
            value={[Math.round(options.quality * 100)]}
            onValueChange={([v]) => onChange({ quality: v / 100 })}
          />
          <p className="text-xs text-muted-foreground">Applies to JPG, WEBP, AVIF and embedded SVG. Lower = smaller file.</p>
        </Field>
      )}

      {hasRaster && (
        <Field label="Resize">
          <Select value={String(options.scale)} onValueChange={(v) => onChange({ scale: Number(v) })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCALES.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s === 1 ? "Original size" : `${s * 100}%`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      {hasOpaque && (
        <Field label="Background" hint="for transparent areas">
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={options.background}
              onChange={(e) => onChange({ background: e.target.value })}
              className="h-9 w-14 cursor-pointer rounded-md border bg-transparent p-1"
              aria-label="Background color"
            />
            <span className="font-mono text-sm uppercase text-muted-foreground">{options.background}</span>
          </div>
          <p className="text-xs text-muted-foreground">JPG and BMP don't support transparency.</p>
        </Field>
      )}

      {hasSvg && (
        <Field label="SVG" hint={options.svgMode === "trace" ? "vector paths" : "raster inside SVG"}>
          <div className="flex gap-2">
            <Select value={options.svgMode} onValueChange={(v) => onChange({ svgMode: v as SvgMode })}>
              <SelectTrigger className="flex-1" aria-label="SVG mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="trace">Trace to vectors</SelectItem>
                <SelectItem value="embed">Embed image</SelectItem>
              </SelectContent>
            </Select>
            {options.svgMode === "trace" && (
              <Select value={String(options.svgColors)} onValueChange={(v) => onChange({ svgColors: Number(v) })}>
                <SelectTrigger className="w-32 shrink-0" aria-label="SVG colors">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SVG_COLORS.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} colors
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {options.svgMode === "trace"
              ? "Best for logos, icons and flat graphics. Photos become posterized and can be large."
              : "Wraps the image in an SVG file (JPEG inside for photos, PNG when it has transparency). It won't scale like a vector."}
          </p>
        </Field>
      )}

      {hasIco && (
        <Field label="ICO sizes" hint="px">
          <div className="flex flex-wrap gap-1.5">
            {ICO_SIZES.map((size) => {
              const active = options.icoSizes.includes(size)
              return (
                <Button
                  key={size}
                  size="sm"
                  variant={active ? "default" : "outline"}
                  className="h-8 min-w-12"
                  aria-pressed={active}
                  onClick={() => {
                    const next = active ? options.icoSizes.filter((s) => s !== size) : [...options.icoSizes, size]
                    if (next.length) onChange({ icoSizes: next })
                  }}
                >
                  {size}
                </Button>
              )
            })}
          </div>
        </Field>
      )}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  )
}
