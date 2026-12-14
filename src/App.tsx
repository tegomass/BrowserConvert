import { useEffect, useMemo, useState } from "react"
import { Archive, ArrowRightLeft, ClipboardPaste, Loader2, Lock, Settings2, Sparkles, Trash2, Zap } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Toaster } from "@/components/ui/sonner"
import { Dropzone } from "@/components/dropzone"
import { FileRow } from "@/components/file-row"
import { FormatSelect } from "@/components/format-select"
import { SettingsPanel } from "@/components/settings-panel"
import { canEncodeAvif, FORMATS, formatBytes, type FormatId } from "@/lib/formats"
import { currentEstimate, outputName, useConverter } from "@/lib/use-converter"

const BASE_OUTPUTS: FormatId[] = ["jpg", "png", "webp", "gif", "bmp", "ico", "tiff", "svg"]
const INPUT_LIST: FormatId[] = ["jpg", "png", "webp", "avif", "gif", "bmp", "ico", "tiff", "svg", "heic", "pdf", "docx", "doc", "pptx", "xlsx"]

export default function App() {
  const c = useConverter()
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
      const { default: JSZip } = await import("jszip")
      const zip = new JSZip()
      const used = new Map<string, number>()
      for (const item of done) {
        // Avoid collisions when two inputs share a base name (e.g. photo.png and photo.webp → photo.jpg).
        let name = outputName(item)
        const n = used.get(name) ?? 0
        used.set(name, n + 1)
        if (n) name = name.replace(/(\.[^.]+)$/, ` (${n})$1`)
        zip.file(name, item.result!.blob)
      }
      const blob = await zip.generateAsync({ type: "blob" })
      const a = document.createElement("a")
      a.href = URL.createObjectURL(blob)
      a.download = "converted-images.zip"
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    } catch {
      toast.error("Could not create the ZIP archive")
    } finally {
      setZipping(false)
    }
  }

  const hasItems = c.items.length > 0

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b bg-card/60 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2.5 px-4">
          <div className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <ArrowRightLeft className="size-4" />
          </div>
          <span className="text-lg font-semibold tracking-tight">Image Convertor</span>
          <span className="ml-auto hidden items-center gap-1.5 text-sm text-muted-foreground sm:flex">
            <Lock className="size-3.5" /> Files never leave your device
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:py-14">
        <section className="mb-8 text-center">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Image Converter</h1>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground sm:text-lg">
            Convert JPG, PNG, WEBP, HEIC, ICO, TIFF, AVIF and more — or pull every image out of a PDF, Word, PowerPoint or Excel file. Free, instant, right in your browser.
          </p>
        </section>

        {!hasItems ? (
          <Dropzone onFiles={c.addFiles} />
        ) : (
          <Card className="gap-0 py-0">
            <div className="flex flex-wrap items-center gap-3 border-b p-4">
              <span className="text-sm font-medium">
                {c.items.length} file{c.items.length > 1 ? "s" : ""}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Convert all to</span>
                <FormatSelect value={commonTarget} onChange={c.setAllOutputs} formats={outputs} placeholder="Mixed" />
              </div>
              <div className="ml-auto flex gap-2">
                <Button variant={showSettings ? "secondary" : "ghost"} size="sm" onClick={() => setShowSettings((s) => !s)}>
                  <Settings2 /> Settings
                </Button>
                <Button variant="ghost" size="sm" onClick={c.clear} disabled={busy}>
                  <Trash2 /> Clear
                </Button>
              </div>
            </div>

            {showSettings && (
              <div className="border-b bg-muted/40 p-5">
                <SettingsPanel options={c.options} onChange={c.updateOptions} targets={targets} />
              </div>
            )}

            <CardContent className="flex flex-col gap-2 p-4">
              {c.items.map((item) => (
                <FileRow
                  key={item.id}
                  item={item}
                  outputs={outputs}
                  onOutput={(f) => c.setOutput(item.id, f)}
                  onConvert={() => c.convertOne(item.id)}
                  estimate={currentEstimate(item, c.options)}
                  onRemove={() => c.remove(item.id)}
                />
              ))}
              <div className="mt-2">
                <Dropzone onFiles={c.addFiles} compact />
              </div>
            </CardContent>

            <div className="flex flex-col-reverse gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-end">
              {sizes.length > 0 && (
                <p className="text-center text-sm text-muted-foreground sm:mr-auto sm:text-left">
                  {totalSize === undefined ? (
                    "Estimating output size…"
                  ) : (
                    <>
                      {done.length === sizes.length ? "Total" : "Estimated total"}:{" "}
                      <span className="font-medium text-foreground">{formatBytes(totalSize)}</span>
                    </>
                  )}
                </p>
              )}
              {done.length > 1 && (
                <Button variant="outline" size="lg" onClick={downloadZip} disabled={zipping}>
                  {zipping ? <Loader2 className="animate-spin" /> : <Archive />} Download all ({done.length}) as ZIP
                </Button>
              )}
              <Button size="lg" className="min-w-44" onClick={c.convertAll} disabled={!pending || busy}>
                {busy ? <Loader2 className="animate-spin" /> : <Zap />}
                {pending ? `Convert ${pending > 1 ? `${pending} files` : ""}` : done.length ? "All converted" : "Convert"}
              </Button>
            </div>
          </Card>
        )}

        <section className="mt-16 grid gap-4 sm:grid-cols-3">
          <Feature icon={<Lock />} title="Private by design">
            Everything runs locally in your browser. Nothing is uploaded to a server.
          </Feature>
          <Feature icon={<Sparkles />} title="Auto-detected format">
            We read the file's real signature, so a mislabeled .png that's really a JPG is handled correctly.
          </Feature>
          <Feature icon={<ClipboardPaste />} title="Paste & go">
            Took a screenshot? Just press Ctrl+V on this page to start converting it.
          </Feature>
        </section>

        <section className="mt-16">
          <h2 className="text-center text-xl font-semibold">Supported formats</h2>
          <Separator className="my-6" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {INPUT_LIST.map((id) => {
              const f = FORMATS[id]
              const isOutput = outputs.includes(id)
              return (
                <div key={id} className="rounded-xl border bg-card p-3">
                  <div className="font-semibold">{f.label}</div>
                  <div className="text-xs text-muted-foreground">{f.description}</div>
                  <div className="mt-2 text-[11px] font-medium text-primary">{isOutput ? "Input & output" : "Input only"}</div>
                </div>
              )
            })}
          </div>
        </section>
      </main>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        Image Convertor — 100% client-side conversion.
      </footer>
      <Toaster position="bottom-center" richColors />
    </div>
  )
}

function Feature({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="mb-3 grid size-9 place-items-center rounded-lg bg-primary/10 text-primary [&>svg]:size-4.5">{icon}</div>
      <h3 className="font-medium">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  )
}
