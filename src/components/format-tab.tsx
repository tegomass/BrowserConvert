import { FORMATS, type FormatId } from "@/lib/formats"
import { cn } from "@/lib/utils"

/**
 * Each format is an index tab with its own colour, so a file's format reads at a glance.
 * Colours are a format code, never decoration: don't reuse them for anything else.
 * Every pair keeps text contrast at 4.5:1 or more.
 */
const DOCUMENT = { bg: "#3a3d39", fg: "#ffffff" }

export const TAB_COLORS: Record<FormatId, { bg: string; fg: string }> = {
  jpg: { bg: "#c23a22", fg: "#ffffff" },
  png: { bg: "#2563c9", fg: "#ffffff" },
  webp: { bg: "#167a51", fg: "#ffffff" },
  avif: { bg: "#7449cf", fg: "#ffffff" },
  gif: { bg: "#e8a317", fg: "#1b1d1f" },
  ico: { bg: "#bf3a6e", fg: "#ffffff" },
  tiff: { bg: "#56667a", fg: "#ffffff" },
  svg: { bg: "#0b7a7a", fg: "#ffffff" },
  bmp: { bg: "#86663a", fg: "#ffffff" },
  heic: { bg: "#5b4e8c", fg: "#ffffff" },
  pdf: DOCUMENT,
  doc: DOCUMENT,
  docx: DOCUMENT,
  pptx: DOCUMENT,
  xlsx: DOCUMENT,
  zip: DOCUMENT,
}

export const tabStyle = (format: FormatId) => ({ backgroundColor: TAB_COLORS[format].bg, color: TAB_COLORS[format].fg })

/** Tab shape: rounded on top like a folder index tab, square where it meets the folder edge. */
export const TAB_SHAPE = "rounded-t-md rounded-b-none font-mono text-xs font-bold tracking-wide"

interface FormatTabProps {
  format: FormatId | null
  className?: string
  title?: string
}

export function FormatTab({ format, className, title }: FormatTabProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-7 min-w-12 items-center justify-center px-2",
        TAB_SHAPE,
        !format && "border border-dashed border-input text-muted-foreground",
        className,
      )}
      style={format ? tabStyle(format) : undefined}
    >
      {format ? FORMATS[format].label : "?"}
    </span>
  )
}
