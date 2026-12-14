import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FormatTab, TAB_SHAPE, tabStyle } from "@/components/format-tab"
import { FORMATS, type FormatId } from "@/lib/formats"
import { cn } from "@/lib/utils"

interface FormatSelectProps {
  value?: FormatId
  onChange: (value: FormatId) => void
  formats: FormatId[]
  placeholder?: string
  className?: string
  disabled?: boolean
  label?: string
}

/** The output format, drawn as the file's coloured index tab: picking a format re-tabs the file. */
export function FormatSelect({ value, onChange, formats, placeholder = "Format", className, disabled, label = "Output format" }: FormatSelectProps) {
  return (
    <Select value={value ?? ""} onValueChange={(v) => onChange(v as FormatId)} disabled={disabled}>
      <SelectTrigger
        aria-label={label}
        style={value ? tabStyle(value) : undefined}
        className={cn(
          "h-8 w-[5.5rem] shrink-0 gap-1 border-0 px-2.5 shadow-none data-[size=default]:h-8 max-sm:data-[size=default]:h-10 hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
          "[&_svg:not([class*='text-'])]:text-current dark:bg-transparent",
          TAB_SHAPE,
          !value && "border border-dashed border-input bg-transparent text-muted-foreground",
          className,
        )}
      >
        <SelectValue placeholder={placeholder}>{value && FORMATS[value].label}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Convert to</SelectLabel>
          {formats.map((id) => (
            <SelectItem key={id} value={id} textValue={FORMATS[id].label} className="gap-3 py-2">
              <FormatTab format={id} className="h-6 min-w-11" />
              <span className="text-sm text-muted-foreground">{FORMATS[id].description}</span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
