import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FORMATS, type FormatId } from "@/lib/formats"
import { cn } from "@/lib/utils"

interface FormatSelectProps {
  value?: FormatId
  onChange: (value: FormatId) => void
  formats: FormatId[]
  placeholder?: string
  className?: string
  disabled?: boolean
}

export function FormatSelect({ value, onChange, formats, placeholder = "Format", className, disabled }: FormatSelectProps) {
  return (
    <Select value={value ?? ""} onValueChange={(v) => onChange(v as FormatId)} disabled={disabled}>
      <SelectTrigger className={cn("w-28 shrink-0 font-semibold", className)} aria-label="Output format">
        <SelectValue placeholder={placeholder}>{value && FORMATS[value].label}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Convert to</SelectLabel>
          {formats.map((id) => (
            <SelectItem key={id} value={id} textValue={FORMATS[id].label}>
              <span className="font-semibold">{FORMATS[id].label}</span>
              <span className="text-xs text-muted-foreground">{FORMATS[id].description}</span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
