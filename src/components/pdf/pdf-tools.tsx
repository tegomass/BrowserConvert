import { useState } from "react"
import { ChevronRight, Eraser, FileImage, Images, LayoutGrid, Merge, Minimize2, Scissors, Stamp, Tags, TextCursorInput } from "lucide-react"
import { FormatTab } from "@/components/format-tab"
import { cn } from "@/lib/utils"
import { ReplaceFileContext } from "./common"
import { CompressPdf, DeleteMetadata, EditMetadata, FillForm, StampPdf } from "./edit-tools"
import { ImagesToPdf } from "./images-to-pdf"
import { MergePdfs, OrganizePdf, PdfToImages, SplitPdf } from "./page-tools"

type ToolId = "to-images" | "from-images" | "merge" | "split" | "organize" | "stamp" | "compress" | "metadata" | "clean" | "form"

const TOOLS: { id: ToolId; title: string; description: string; icon: React.ReactNode }[] = [
  { id: "merge", title: "Merge", description: "Join several PDFs into one", icon: <Merge /> },
  { id: "split", title: "Split", description: "Extract pages or cut into several files", icon: <Scissors /> },
  { id: "organize", title: "Organize pages", description: "Reorder, rotate and delete pages", icon: <LayoutGrid /> },
  { id: "compress", title: "Compress", description: "Shrink the images inside a PDF", icon: <Minimize2 /> },
  { id: "to-images", title: "PDF to images", description: "Turn each page into an image", icon: <FileImage /> },
  { id: "from-images", title: "Images to PDF", description: "Combine photos or scans into a PDF", icon: <Images /> },
  { id: "stamp", title: "Watermark & page numbers", description: "Stamp text on every page", icon: <Stamp /> },
  { id: "metadata", title: "Edit properties", description: "Title, author, subject, keywords", icon: <Tags /> },
  { id: "clean", title: "Delete metadata", description: "Author, dates and hidden details", icon: <Eraser /> },
  { id: "form", title: "Fill a form", description: "Fill in a PDF's form fields", icon: <TextCursorInput /> },
]

interface PdfToolsProps {
  /** Hands rendered page images to the image converter. */
  onImages: (files: File[]) => void
}

/** The PDF mode: tool list on the left, the chosen tool on the right, in the same two columns as the converter. */
export function PdfTools({ onImages }: PdfToolsProps) {
  const [tool, setTool] = useState<ToolId | null>(null)
  // Bumped to restart the tool from scratch with a dropped file in place of the current one.
  const [run, setRun] = useState<{ count: number; file?: File }>({ count: 0 })
  const current = TOOLS.find((t) => t.id === tool)
  const pick = (id: ToolId) => {
    setTool(id)
    setRun((r) => ({ count: r.count + 1 }))
  }

  return (
    <main className="mx-auto grid w-full max-w-[1240px] flex-1 content-start items-start gap-6 px-5 py-6 sm:px-8 sm:py-10 lg:grid-cols-[400px_1fr] lg:gap-12 lg:py-12">
      <section className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-8" aria-label="PDF tools">
        <div className={current ? "max-lg:hidden" : undefined}>
          <h1 className="text-[2rem] leading-[1.05] font-extrabold tracking-[-0.025em] text-balance sm:text-[2.75rem]">Merge, split and shrink PDFs.</h1>
          <p className="mt-3 max-w-[38ch] text-base text-pretty text-muted-foreground sm:text-[17px]">
            Reorder and rotate pages, stamp them, fill forms, or turn pages into images and back. Your PDFs never leave this browser.
          </p>
        </div>
        <nav aria-label="Choose a PDF tool">
          <ul className="overflow-hidden rounded-xl border bg-card">
            {TOOLS.map((t) => (
              <li key={t.id} className="border-b border-hairline last:border-b-0">
                <button
                  type="button"
                  aria-current={tool === t.id ? "page" : undefined}
                  onClick={() => pick(t.id)}
                  className={cn(
                    "relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&>svg]:size-4 [&>svg]:shrink-0",
                    tool === t.id && "bg-accent before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-foreground",
                  )}
                >
                  {t.icon}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{t.title}</span>
                    <span className="block text-sm text-muted-foreground">{t.description}</span>
                  </span>
                  <ChevronRight className="text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      <section className={cn("min-w-0 rounded-xl border bg-card max-lg:order-first", !current && "max-lg:hidden")} aria-label={current ? current.title : "PDF tool"}>
        {current ? (
          <>
            <div className="flex items-center gap-3 border-b px-4 py-3.5 sm:px-5">
              <FormatTab format="pdf" />
              <h2 className="text-base font-bold">{current.title}</h2>
              <button type="button" className="ml-auto text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline lg:hidden" onClick={() => setTool(null)}>
                All tools
              </button>
            </div>
            <div className="p-4 sm:p-5">
              {/* Keyed so switching tools, or replacing the file, starts from a clean state. */}
              <ReplaceFileContext value={(file) => setRun((r) => ({ count: r.count + 1, file }))}>
                <ToolView key={`${current.id}-${run.count}`} id={current.id} initialFile={run.file} onImages={onImages} />
              </ReplaceFileContext>
            </div>
          </>
        ) : (
          <div className="px-5 py-8 sm:px-8 sm:py-10">
            <h2 className="text-base font-bold">Pick a tool</h2>
            <p className="mt-2 max-w-[48ch] text-sm text-muted-foreground">
              Choose what to do on the left, then add your PDF. Each tool gives you a new file to download; your original isn't changed.
            </p>
          </div>
        )}
      </section>
    </main>
  )
}

function ToolView({ id, initialFile, onImages }: { id: ToolId; initialFile?: File } & PdfToolsProps) {
  switch (id) {
    case "to-images":
      return <PdfToImages initialFile={initialFile} onImages={onImages} onExtract={(file) => onImages([file])} />
    case "from-images":
      return <ImagesToPdf />
    case "merge":
      return <MergePdfs />
    case "split":
      return <SplitPdf initialFile={initialFile} />
    case "organize":
      return <OrganizePdf initialFile={initialFile} />
    case "compress":
      return <CompressPdf initialFile={initialFile} />
    case "stamp":
      return <StampPdf initialFile={initialFile} />
    case "metadata":
      return <EditMetadata initialFile={initialFile} />
    case "clean":
      return <DeleteMetadata initialFile={initialFile} />
    case "form":
      return <FillForm initialFile={initialFile} />
  }
}
