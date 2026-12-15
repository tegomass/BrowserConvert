import { useEffect, useMemo, useState } from "react"
import { Archive, ArrowRight, Check, CopyX, Loader2, Lock, Settings2, Trash2, Zap } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import { Dropzone } from "@/components/dropzone"
import { FileRow } from "@/components/file-row"
import { FormatSelect } from "@/components/format-select"
import { FormatTab } from "@/components/format-tab"
import { SettingsPanel } from "@/components/settings-panel"
import { PdfTools } from "@/components/pdf/pdf-tools"
import { Logo } from "@/components/logo"
import { PageDropOverlay } from "@/components/page-drop"
import { downloadBlob, zipFiles } from "@/lib/download"
import { appConfig } from "@/config"
import { cn } from "@/lib/utils"
import { canEncodeAvif, FORMATS, formatBytes, type FormatId } from "@/lib/formats"
import { currentEstimate, duplicateGroups, outputName, useConverter } from "@/lib/use-converter"

const BASE_OUTPUTS: FormatId[] = ["jpg", "png", "webp", "gif", "bmp", "ico", "tiff", "svg"]
const INPUT_LIST: FormatId[] = ["jpg", "png", "webp", "avif", "gif", "bmp", "ico", "tiff", "svg", "heic", "pdf", "docx", "doc", "pptx", "xlsx", "zip"]

type Mode = "images" | "pdf"

const MODES: { id: Mode; label: string }[] = [
  { id: "images", label: "Images" },
  { id: "pdf", label: "PDF tools" },
]

export default function App() {
  const c = useConverter()
  const [mode, setMode] = useState<Mode>("images")
  const [outputs, setOutputs] = useState(BASE_OUTPUTS)
  const [showSettings, setShowSettings] = useState(false)
  const [zipping, setZipping] = useState(false)

  useEffect(() => {
    canEncodeAvif().then((ok) => ok && setOutputs([...BASE_OUTPUTS.slice(0, 3), "avif", ...BASE_OUTPUTS.slice(3)]))
  }, [])

  const targets = useMemo(() => new Set(c.items.filter((i) => i.status !== "error").map((i) => i.outputFormat)), [c.items])
  const commonTarget = targets.size === 1 ? [...targets][0] : undefined
  const pending = c.items.filter((i) => i.status === "ready").length
  const busy = c.items.some((i) => i.status === "converting" || i.status === "loading")
  const done = c.items.filter((i) => i.status === "done" && i.result)

  // Sum of converted sizes, or of estimates for files not yet converted.
  const sizes = c.items
    .filter((i) => i.status === "ready" || i.status === "done")
    .map((i) => currentEstimate(i, c.options)?.result?.blob.size)
  const totalSize = sizes.every((s) => s !== undefined) ? sizes.reduce((a, b) => a + b, 0) : undefined

  const downloadZip = async () => {
    setZipping(true)
    try {
      // zipFiles renames collisions, e.g. photo.png and photo.webp both becoming photo.jpg.
      const blob = await zipFiles(done.map((item) => ({ name: outputName(item), blob: item.result!.blob })))
      downloadBlob(blob, "converted-images.zip")
    } catch {
      toast.error("Could not create the ZIP archive")
    } finally {
      setZipping(false)
    }
  }

  const dupGroups = useMemo(() => duplicateGroups(c.items), [c.items])
  const duplicateIds = new Set(dupGroups.flat().map((i) => i.id))
  // Removing duplicates keeps one image per group.
  const extraCopies = dupGroups.reduce((n, g) => n + g.length - 1, 0)

  const hasItems = c.items.length > 0
  // Size bars share one scale so their lengths compare across the list.
  const scale = Math.max(0, ...c.items.flatMap((i) => [i.file.size, currentEstimate(i, c.options)?.result?.blob.size ?? 0]))

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b bg-bar">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-3 px-5 sm:px-8">
          <Logo />
          <span className="text-[17px] font-extrabold tracking-tight max-sm:sr-only">{appConfig.name}</span>
          <nav aria-label="Tools" className="flex h-full items-stretch gap-1 sm:ml-3">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-current={mode === m.id ? "page" : undefined}
                onClick={() => setMode(m.id)}
                className={cn(
                  "-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  mode === m.id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {m.id === "pdf" ? (
                  <>
                    PDF<span className="max-sm:hidden"> tools</span>
                  </>
                ) : (
                  m.label
                )}
                {m.id === "images" && hasItems && mode !== "images" && <span className="font-mono text-xs tabular-nums">{c.items.length}</span>}
              </button>
            ))}
          </nav>
          <span className="ml-auto inline-flex -rotate-2 items-center gap-1.5 rounded-[4px] border-2 border-stamp px-2 py-1 font-mono text-[11px] leading-none font-bold tracking-wider text-stamp uppercase">
            <Lock className="size-3" aria-hidden />
            <span className="sm:hidden">On your device</span>
            <span className="max-sm:hidden">Converted on your device · nothing uploaded</span>
          </span>
        </div>
      </header>

      {mode === "pdf" ? (
        <PdfTools
          onImages={(files) => {
            c.addFiles(files)
            setMode("images")
          }}
        />
      ) : (
        <>
          <main className="mx-auto grid w-full max-w-[1240px] flex-1 content-start items-start gap-6 px-5 py-6 sm:px-8 sm:py-10 lg:grid-cols-[400px_1fr] lg:gap-12 lg:py-12">
            <section className="flex flex-col gap-6 lg:sticky lg:top-8" aria-label="Add files">
              <div className={hasItems ? "max-lg:hidden" : undefined}>
                <h1 className="text-[2rem] leading-[1.05] font-extrabold tracking-[-0.025em] text-balance sm:text-[2.75rem]">
                  Convert images and pull them out of documents.
                </h1>
                <p className="mt-3 max-w-[38ch] text-base text-pretty text-muted-foreground sm:text-[17px]">
                  JPG, PNG, WEBP, HEIC, ICO, TIFF, AVIF and more. Pick your files, choose a format, download. Everything happens in your browser.
                </p>
              </div>
              <Dropzone onFiles={c.addFiles} compact={hasItems} />
              <div className="max-lg:hidden">
                <p className="text-sm font-semibold">Converts to</p>
                <ul className="mt-2.5 flex flex-wrap items-end gap-x-1.5 gap-y-3 [&>li]:border-b-[1.5px] [&>li]:border-foreground">
                  {outputs.map((id) => (
                    <li key={id}>
                      <FormatTab format={id} title={FORMATS[id].description} />
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="rounded-xl border bg-card" aria-label="Your files">
              {!hasItems ? (
                <EmptyStack />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b px-4 py-3.5 sm:px-5">
                    <h2 className="text-base font-bold">
                      {c.items.length} file{c.items.length > 1 ? "s" : ""}
                    </h2>
                    <div className="flex items-center gap-2.5 max-sm:order-last max-sm:w-full">
                      <span className="text-sm text-muted-foreground">Convert all to</span>
                      <FormatSelect value={commonTarget} onChange={c.setAllOutputs} formats={outputs} placeholder="Mixed" label="Convert all files to" />
                    </div>
                    <div className="ml-auto flex gap-1">
                      {extraCopies > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={c.removeDuplicates}
                          disabled={busy}
                          aria-label={`Remove ${extraCopies} duplicate${extraCopies > 1 ? "s" : ""}, keeping the largest of each`}
                          title="Keeps the largest image of each look-alike group"
                          className="max-sm:size-10 max-sm:px-0"
                        >
                          <CopyX /> <span className="max-sm:hidden">Remove {extraCopies} duplicate{extraCopies > 1 ? "s" : ""}</span>
                        </Button>
                      )}
                      <Button
                        variant={showSettings ? "secondary" : "ghost"}
                        size="sm"
                        onClick={() => setShowSettings((s) => !s)}
                        aria-expanded={showSettings}
                        aria-controls="settings"
                        aria-label="Settings"
                        className="max-sm:size-10 max-sm:px-0"
                      >
                        <Settings2 /> <span className="max-sm:hidden">Settings</span>
                      </Button>
                      <Button variant="ghost" size="sm" onClick={c.clear} disabled={busy} aria-label="Clear all files" className="max-sm:size-10 max-sm:px-0">
                        <Trash2 /> <span className="max-sm:hidden">Clear</span>
                      </Button>
                    </div>
                  </div>

                  {showSettings && (
                    <div id="settings" className="border-b bg-muted px-4 py-5 sm:px-5">
                      <SettingsPanel options={c.options} onChange={c.updateOptions} targets={targets} />
                    </div>
                  )}

                  <ul>
                    {c.items.map((item) => (
                      <FileRow
                        key={item.id}
                        item={item}
                        outputs={outputs}
                        onOutput={(f) => c.setOutput(item.id, f)}
                        onConvert={() => c.convertOne(item.id)}
                        estimate={currentEstimate(item, c.options)}
                        scale={scale}
                        onRemove={() => c.remove(item.id)}
                        duplicate={duplicateIds.has(item.id)}
                      />
                    ))}
                  </ul>

                  <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-b-xl border-t bg-card px-4 py-3.5 sm:px-5">
                    {sizes.length > 0 && (
                      <p className="mr-auto font-mono text-[13px] text-muted-foreground">
                        {totalSize === undefined ? (
                          "Estimating size…"
                        ) : (
                          <>
                            {done.length === sizes.length ? "Total" : "Estimated total"}{" "}
                            <span className="font-bold text-foreground">{formatBytes(totalSize)}</span>
                          </>
                        )}
                      </p>
                    )}
                    <div className="flex w-full gap-2 sm:w-auto">
                      {done.length > 1 && (
                        <Button variant="outline" size="lg" className="h-11 flex-1 sm:flex-none" onClick={downloadZip} disabled={zipping}>
                          {zipping ? <Loader2 className="animate-spin" /> : <Archive />} ZIP of {done.length}
                        </Button>
                      )}
                      <Button size="lg" className="h-11 min-w-44 flex-1 text-[15px] sm:flex-none" onClick={c.convertAll} disabled={!pending || busy}>
                        {busy ? <Loader2 className="animate-spin" /> : done.length && !pending ? <Check /> : <Zap />}
                        {pending ? `Convert ${pending > 1 ? `${pending} files` : "1 file"}` : done.length ? "All converted" : "Convert"}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </main>

          <section className="border-t bg-bar" aria-labelledby="formats-heading">
            <div className="mx-auto grid max-w-[1240px] gap-x-12 gap-y-5 px-5 py-14 sm:px-8 lg:grid-cols-[400px_1fr] lg:gap-y-12">
              <div>
                <h2 id="formats-heading" className="text-2xl font-extrabold tracking-tight">
                  Every format it reads
                </h2>
                <p className="mt-2 max-w-[38ch] text-muted-foreground">
                  Documents aren't converted as a whole: their embedded images are pulled out and added to your list. A ZIP is unpacked the same way.
                </p>
              </div>
              <ul className="grid gap-x-8 sm:grid-cols-2">
                {INPUT_LIST.map((id) => (
                  <li key={id} className="flex items-center gap-3 border-b border-hairline py-2.5">
                    <FormatTab format={id} className="min-w-14" />
                    <span className="text-sm">{FORMATS[id].description}</span>
                    <span className="ml-auto font-mono text-[11px] whitespace-nowrap text-muted-foreground uppercase">
                      {outputs.includes(id) ? "In · Out" : "In"}
                    </span>
                  </li>
                ))}
              </ul>

              <h2 className="mt-12 text-2xl font-extrabold tracking-tight lg:mt-0 lg:pt-6">Good to know</h2>
              <dl className="grid gap-x-8 lg:pt-6">
                <Fact term="Nothing is uploaded">Decoding, conversion and extraction run in this browser tab. Your files stay on your device.</Fact>
                <Fact term="Real format, not the name">The file's signature is read, so a .png that's really a JPG still converts correctly.</Fact>
                <Fact term="Paste a screenshot">Press Ctrl + V anywhere on the page, or use the Paste button.</Fact>
              </dl>
            </div>
          </section>
        </>
      )}

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        {appConfig.name}
        {appConfig.tagline && <> · {appConfig.tagline}</>}
        {appConfig.sourceUrl && (
          <>
            {" · "}
            <a href={appConfig.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground">
              Source
            </a>
          </>
        )}
      </footer>
      <PageDropOverlay />
      <Toaster position="bottom-center" richColors />
    </div>
  )
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-hairline py-3.5 sm:grid-cols-[13rem_1fr] sm:gap-6">
      <dt className="font-bold">{term}</dt>
      <dd className="text-muted-foreground">{children}</dd>
    </div>
  )
}

const STEPS = [
  ["Add files", "Choose files, paste a screenshot, or drop them anywhere on the page. A ZIP converts a whole batch."],
  ["Pick a format", "Each file gets a coloured tab. Tap or click it to change the format."],
  ["Convert and download", "One at a time, or all at once as a ZIP."],
] as const

function EmptyStack() {
  return (
    <div className="px-5 py-8 sm:px-8 sm:py-10">
      <h2 className="text-base font-bold">Your files will stack here</h2>
      <ol className="mt-4">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-4 border-b border-hairline py-4 last:border-b-0">
            <span className="grid size-7 shrink-0 place-items-center rounded-full border-[1.5px] border-foreground font-mono text-xs font-bold">{i + 1}</span>
            <div>
              <p className="font-semibold">{title}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex items-center gap-2" aria-hidden>
        <FormatTab format="heic" />
        <ArrowRight className="size-4 text-muted-foreground" />
        <FormatTab format="jpg" />
        <span className="ml-2 text-sm text-muted-foreground">iPhone photo to JPG, for example</span>
      </div>
    </div>
  )
}
