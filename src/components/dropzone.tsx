import { useEffect, useRef, useState } from "react"
import { ClipboardPaste, ImagePlus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DOCUMENT_FORMATS, FORMATS, INPUT_ACCEPT } from "@/lib/formats"
import { cn } from "@/lib/utils"

interface DropzoneProps {
  onFiles: (files: File[]) => void
  compact?: boolean
}

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/svg+xml": "svg",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
}

function namePasted(blob: Blob, index: number) {
  const ext = MIME_EXT[blob.type] ?? blob.type.split("/")[1] ?? "png"
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")
  return new File([blob], `pasted-${stamp}${index ? `-${index}` : ""}.${ext}`, { type: blob.type })
}

const DOCUMENT_MIMES = new Set(DOCUMENT_FORMATS.map((id) => FORMATS[id].mime))

// Some OS/browser combos report an empty MIME type, so fall back to the extension.
const IMAGE_EXT = /\.(jpe?g|jfif|png|apng|webp|gif|bmp|dib|ico|cur|tiff?|avif|svg|heic|heif|pdf|docx?|docm|dotx?|dotm|pptx|pptm|potx|potm|ppsx|ppsm|xlsx|xlsm|xltx|xltm)$/i

/** Keeps only images and documents we can extract images from; clipboard files from screenshots often come without a useful name. */
function imagesFrom(files: Iterable<File>) {
  return [...files]
    .filter((f) => f.type.startsWith("image/") || DOCUMENT_MIMES.has(f.type) || IMAGE_EXT.test(f.name))
    .map((f, i) => (!f.name || f.name === "image.png" ? namePasted(f, i) : f))
}

export function Dropzone({ onFiles, compact }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

  // Ctrl/Cmd+V anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]")) return
      const files = imagesFrom(e.clipboardData?.files ?? [])
      if (files.length) {
        e.preventDefault()
        onFiles(files)
        toast.success(`Pasted ${files.length} image${files.length > 1 ? "s" : ""} from clipboard`)
      } else if (e.clipboardData?.types.length) {
        toast.error("Your clipboard doesn't contain an image")
      }
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [onFiles])

  const pasteFromButton = async () => {
    if (!navigator.clipboard?.read) {
      toast.error("Clipboard access isn't supported here — press Ctrl+V instead")
      return
    }
    try {
      const entries = await navigator.clipboard.read()
      const blobs: Blob[] = []
      for (const entry of entries) {
        const type = entry.types.find((t) => t.startsWith("image/"))
        if (type) blobs.push(await entry.getType(type))
      }
      if (!blobs.length) {
        toast.error("Your clipboard doesn't contain an image")
        return
      }
      onFiles(blobs.map(namePasted))
      toast.success(`Pasted ${blobs.length} image${blobs.length > 1 ? "s" : ""} from clipboard`)
    } catch {
      toast.error("Clipboard permission denied — press Ctrl+V instead")
    }
  }

  const pick = () => inputRef.current?.click()

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault()
        dragDepth.current++
        setDragging(true)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        if (--dragDepth.current === 0) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        dragDepth.current = 0
        setDragging(false)
        const files = imagesFrom(e.dataTransfer.files)
        if (files.length) onFiles(files)
        else toast.error("Please drop images, PDFs or Office documents")
      }}
      className={cn(
        "relative rounded-xl border-[1.5px] border-dashed bg-tray transition-colors",
        dragging ? "border-foreground bg-card" : "border-input hover:border-foreground/60",
        compact ? "p-4" : "px-6 py-8 sm:py-10",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={INPUT_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const files = imagesFrom(e.target.files ?? [])
          if (files.length) onFiles(files)
          e.target.value = ""
        }}
      />

      {compact ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="mr-auto text-sm font-semibold">Add more files</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={pasteFromButton}>
              <ClipboardPaste /> Paste
            </Button>
            <Button size="sm" onClick={pick}>
              <ImagePlus /> Choose files
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center">
          <p className="text-xl font-bold tracking-tight">Drop files here</p>
          <p className="mt-1.5 text-sm text-muted-foreground">Images, PDFs, Word, PowerPoint or Excel files</p>
          <div className="mt-6 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            <Button size="lg" className="h-12 px-6 text-base" onClick={pick}>
              <ImagePlus className="size-5" /> Choose files
            </Button>
            <Button size="lg" variant="outline" className="h-12 px-5 text-base" onClick={pasteFromButton}>
              <ClipboardPaste className="size-5" /> Paste
            </Button>
          </div>
          <p className="mt-5 text-sm text-muted-foreground max-sm:hidden">
            Took a screenshot? Press <Kbd>Ctrl</Kbd> + <Kbd>V</Kbd> anywhere on this page.
          </p>
        </div>
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl bg-card/90 text-lg font-bold">
          Drop to add
        </div>
      )}
    </div>
  )
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-b-2 bg-card px-1.5 py-0.5 font-mono text-xs font-semibold text-foreground">{children}</kbd>
  )
}
