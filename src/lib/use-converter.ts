import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { convert, decode, DEFAULT_OPTIONS, type ConvertOptions, type ConvertResult } from "./convert"
import { defaultOutputFor, detectFormat, DOCUMENT_FORMATS, FORMATS, type FormatId } from "./formats"
import { MAX_IMAGES, type Extraction } from "./extract-utils"
// Small: JSZip itself is loaded only when a ZIP is opened.
import { extractZip, MAX_ARCHIVE_FILES } from "./archive"
import { fingerprint, looksAlike, type Fingerprint } from "./duplicates"

export type ItemStatus = "loading" | "ready" | "converting" | "done" | "error"

/** A background conversion run for a given output format + settings, used as the size estimate. */
export interface Prepared {
  key: string
  result?: ConvertResult
  error?: string
}

export interface ImageItem {
  id: string
  file: File
  name: string
  inputFormat: FormatId | null
  outputFormat: FormatId
  width?: number
  height?: number
  thumbUrl?: string
  status: ItemStatus
  error?: string
  prepared?: Prepared
  result?: ConvertResult & { url: string }
  /** Shared by images that look like the same picture; see duplicateGroups. */
  similar?: string
}

/** Groups of items marked as looking alike, only those with two or more members left. */
export function duplicateGroups(items: ImageItem[]) {
  const groups = new Map<string, ImageItem[]>()
  for (const it of items) if (it.similar) groups.set(it.similar, [...(groups.get(it.similar) ?? []), it])
  return [...groups.values()].filter((g) => g.length > 1)
}

const THUMB_SIZE = 160
// Wait for settings to settle (e.g. while dragging the quality slider) before re-estimating.
const ESTIMATE_DELAY = 250

function makeThumb(canvas: HTMLCanvasElement): Promise<string> {
  const ratio = Math.min(1, THUMB_SIZE / Math.max(canvas.width, canvas.height))
  const thumb = document.createElement("canvas")
  thumb.width = Math.max(1, Math.round(canvas.width * ratio))
  thumb.height = Math.max(1, Math.round(canvas.height * ratio))
  const ctx = thumb.getContext("2d")!
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height)
  return new Promise((resolve) => thumb.toBlob((b) => resolve(b ? URL.createObjectURL(b) : ""), "image/png"))
}

export function outputName(item: ImageItem) {
  const base = item.name.replace(/\.[^./\\]+$/, "") || "image"
  return `${base}.${FORMATS[item.outputFormat].ext}`
}

export function jobKey(item: Pick<ImageItem, "outputFormat">, options: ConvertOptions) {
  return `${item.outputFormat}|${JSON.stringify(options)}`
}

/** The estimate for the item's current format and settings, or undefined while it's being computed. */
export function currentEstimate(item: ImageItem, options: ConvertOptions) {
  return item.prepared?.key === jobKey(item, options) ? item.prepared : undefined
}

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

interface Detected {
  file: File
  inputFormat: FormatId | null
}

const detectAll = (files: File[]) =>
  Promise.all(files.map(async (file): Promise<Detected> => ({ file, inputFormat: await detectFormat(file) })))

// Each extractor is loaded only when a file of that type is added.
const EXTRACTORS: Partial<Record<FormatId, () => Promise<(file: File) => Promise<Extraction>>>> = {
  pdf: () => import("./pdf").then((m) => m.extractPdfImages),
  docx: () => import("./office").then((m) => (file) => m.extractOoxmlImages(file, "docx")),
  pptx: () => import("./office").then((m) => (file) => m.extractOoxmlImages(file, "pptx")),
  xlsx: () => import("./office").then((m) => (file) => m.extractOoxmlImages(file, "xlsx")),
  doc: () => import("./office").then((m) => m.extractDocImages),
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** Extracts a document's embedded images as image files, reporting progress via toasts. */
async function expandDocument(doc: File, format: FormatId): Promise<File[]> {
  const toastId = toast.loading(`Extracting images from ${doc.name}…`)
  try {
    const extract = await EXTRACTORS[format]!()
    const { files, source, truncated, skipped } = await extract(doc)
    const notes = [
      truncated && `stopped at the ${MAX_IMAGES}-image limit`,
      skipped && `${plural(skipped, "EMF/WMF drawing")} skipped, browsers can't open them`,
    ].filter(Boolean)
    const suffix = notes.length ? ` (${notes.join("; ")})` : ""

    if (!files.length) toast.warning(`No images found in ${doc.name}${suffix}`, { id: toastId })
    else if (source === "pages")
      toast.info(`No embedded images in ${doc.name}: added ${plural(files.length, "page")} as ${files.length === 1 ? "an image" : "images"} instead${suffix}`, { id: toastId })
    else toast.success(`Extracted ${plural(files.length, "image")} from ${doc.name}${suffix}`, { id: toastId })
    return files
  } catch (e) {
    const locked = e instanceof Error && e.name === "PasswordException"
    toast.error(locked ? `${doc.name} is password-protected` : `Could not read ${doc.name}`, { id: toastId })
    return []
  }
}

/** Unpacks a ZIP's supported files, reporting the result via a toast. */
async function expandArchive(archive: File): Promise<File[]> {
  const toastId = toast.loading(`Opening ${archive.name}…`)
  try {
    const { files, unsupported, truncated } = await extractZip(archive)
    const notes = [
      truncated && `stopped at the ${MAX_ARCHIVE_FILES}-file limit`,
      unsupported && `${plural(unsupported, "unsupported file")} skipped`,
    ].filter(Boolean)
    const suffix = notes.length ? ` (${notes.join("; ")})` : ""
    if (!files.length) toast.warning(`No images or documents found in ${archive.name}${suffix}`, { id: toastId })
    else toast.success(`Added ${plural(files.length, "file")} from ${archive.name}${suffix}`, { id: toastId })
    return files
  } catch (e) {
    const locked = e instanceof Error && /encrypt/i.test(e.message)
    toast.error(locked ? `${archive.name} is password-protected` : `Could not open ${archive.name}`, { id: toastId })
    return []
  }
}

// A ZIP inside a ZIP is opened too, but not deeper than this.
const MAX_ARCHIVE_DEPTH = 2

export function useConverter() {
  const [items, setItems] = useState<ImageItem[]>([])
  const [options, setOptions] = useState<ConvertOptions>(DEFAULT_OPTIONS)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const optionsRef = useRef(options)
  optionsRef.current = options

  // Decoded pixels are kept so estimates and conversions don't re-decode (HEIC decoding is slow).
  const decoded = useRef(new Map<string, Promise<HTMLCanvasElement>>())
  const getCanvas = useCallback((item: ImageItem) => {
    let canvas = decoded.current.get(item.id)
    if (!canvas) {
      canvas = decode(item.file, item.inputFormat)
      decoded.current.set(item.id, canvas)
    }
    return canvas
  }, [])

  // Fingerprints of decoded items, to spot the same picture coming from different files.
  const prints = useRef(new Map<string, Fingerprint>())

  const patch = useCallback((id: string, changes: Partial<ImageItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...changes } : it)))
  }, [])

  const revoke = (item: ImageItem) => {
    if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl)
    if (item.result) URL.revokeObjectURL(item.result.url)
  }

  useEffect(() => () => itemsRef.current.forEach(revoke), [])

  /** Adds images to the list. Returns how many were dropped as exact copies and how many were marked as look-alikes. */
  const addImages = useCallback(
    async (detected: Detected[]) => {
      let copies = 0
      let similar = 0
      const fresh = detected.map(
        ({ file, inputFormat }): ImageItem => ({
          id: crypto.randomUUID(),
          file,
          name: file.name,
          inputFormat,
          outputFormat: defaultOutputFor(inputFormat),
          status: "loading",
        }),
      )
      setItems((prev) => [...prev, ...fresh])

      // Decode each file once up front to validate it, read its dimensions and build a thumbnail
      // (browsers can't display HEIC or TIFF directly).
      for (const item of fresh) {
        let canvas: HTMLCanvasElement
        try {
          canvas = await getCanvas(item)
        } catch (e) {
          decoded.current.delete(item.id)
          patch(item.id, { status: "error", error: message(e, "Unsupported image") })
          continue
        }
        let print: Fingerprint | undefined
        try {
          print = await fingerprint(canvas)
        } catch {
          // Not worth failing the file over: it just isn't checked for duplicates.
        }
        if (print) {
          const known = [...prints.current]
          // A pixel-identical copy adds nothing, so it's dropped.
          if (known.some(([, p]) => p.exact === print.exact)) {
            copies++
            decoded.current.delete(item.id)
            setItems((prev) => prev.filter((it) => it.id !== item.id))
            continue
          }
          prints.current.set(item.id, print)
          const match = known.find(([, p]) => looksAlike(p, print))
          if (match) {
            similar++
            const [otherId] = match
            setItems((prev) => {
              const group = prev.find((it) => it.id === otherId)?.similar ?? otherId
              return prev.map((it) => (it.id === otherId || it.id === item.id ? { ...it, similar: group } : it))
            })
          }
        }
        patch(item.id, { width: canvas.width, height: canvas.height, thumbUrl: await makeThumb(canvas), status: "ready" })
      }
      return { copies, similar }
    },
    [getCanvas, patch],
  )

  const addFiles = useCallback(
    async (files: File[]) => {
      let copies = 0
      let similar = 0
      const addBatch = async (detected: Detected[]) => {
        const r = await addImages(detected)
        copies += r.copies
        similar += r.similar
      }
      const add = async (files: File[], depth: number): Promise<void> => {
        const detected = await detectAll(files)
        // Add plain images right away; documents and archives can take a while to extract.
        const isDocument = (d: Detected) => d.inputFormat !== null && DOCUMENT_FORMATS.includes(d.inputFormat)
        await addBatch(detected.filter((d) => !isDocument(d)))
        for (const { file, inputFormat } of detected.filter(isDocument)) {
          if (inputFormat !== "zip") await addBatch(await detectAll(await expandDocument(file, inputFormat!)))
          else if (depth < MAX_ARCHIVE_DEPTH) await add(await expandArchive(file), depth + 1)
          else toast.warning(`Skipped ${file.name}: archives nested this deep aren't opened`)
        }
      }
      await add(files, 0)
      const notes = [copies && `skipped ${plural(copies, "exact duplicate")}`, similar && `marked ${similar} that look like images already in the list`].filter(Boolean)
      if (notes.length) toast.info(`Duplicates: ${notes.join("; ")}`)
    },
    [addImages],
  )

  // Runs one background conversion at a time for every ready item whose estimate is stale.
  const estimating = useRef(false)
  const estimateAgain = useRef(false)
  const runEstimates = useCallback(async () => {
    if (estimating.current) {
      estimateAgain.current = true
      return
    }
    estimating.current = true
    // State updates land asynchronously, so remember what this run already did.
    const finished = new Map<string, string>()
    try {
      for (;;) {
        const opts = optionsRef.current
        const next = itemsRef.current.find((it) => {
          const key = jobKey(it, opts)
          return it.status === "ready" && it.prepared?.key !== key && finished.get(it.id) !== key
        })
        if (!next) break
        const key = jobKey(next, opts)
        finished.set(next.id, key)
        let prepared: Prepared
        try {
          prepared = { key, result: await convert(await getCanvas(next), next.outputFormat, opts) }
        } catch (e) {
          prepared = { key, error: message(e, "Conversion failed") }
        }
        // Don't overwrite a result from an explicit Convert that finished meanwhile.
        setItems((prev) => prev.map((it) => (it.id === next.id && it.status === "ready" ? { ...it, prepared } : it)))
      }
    } finally {
      estimating.current = false
      if (estimateAgain.current) {
        estimateAgain.current = false
        setTimeout(runEstimates, ESTIMATE_DELAY)
      }
    }
  }, [getCanvas])

  useEffect(() => {
    const timer = setTimeout(runEstimates, ESTIMATE_DELAY)
    return () => clearTimeout(timer)
  }, [items, options, runEstimates])

  const resetResult = (item: ImageItem): Partial<ImageItem> => {
    if (item.result) URL.revokeObjectURL(item.result.url)
    return item.status === "done" ? { result: undefined, status: "ready" } : {}
  }

  const setOutput = useCallback((id: string, outputFormat: FormatId) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...resetResult(it), outputFormat } : it)))
  }, [])

  const setAllOutputs = useCallback((outputFormat: FormatId) => {
    setItems((prev) => prev.map((it) => (it.status === "error" ? it : { ...it, ...resetResult(it), outputFormat })))
  }, [])

  const updateOptions = useCallback((changes: Partial<ConvertOptions>) => {
    setOptions((o) => ({ ...o, ...changes }))
    // Previously converted files are stale once settings change.
    setItems((prev) => prev.map((it) => ({ ...it, ...resetResult(it) })))
  }, [])

  const remove = useCallback((id: string) => {
    decoded.current.delete(id)
    prints.current.delete(id)
    setItems((prev) => {
      const item = prev.find((it) => it.id === id)
      if (item) revoke(item)
      return prev.filter((it) => it.id !== id)
    })
  }, [])

  const clear = useCallback(() => {
    itemsRef.current.forEach(revoke)
    decoded.current.clear()
    prints.current.clear()
    setItems([])
  }, [])

  /** Keeps the largest image of each look-alike group and removes the rest. */
  const removeDuplicates = useCallback(() => {
    const drop = new Set<string>()
    for (const group of duplicateGroups(itemsRef.current)) {
      const area = (it: ImageItem) => (it.width ?? 0) * (it.height ?? 0)
      const keep = group.reduce((best, it) => (area(it) > area(best) ? it : best))
      for (const it of group) if (it !== keep) drop.add(it.id)
    }
    if (!drop.size) return
    for (const id of drop) {
      decoded.current.delete(id)
      prints.current.delete(id)
    }
    setItems((prev) => {
      prev.filter((it) => drop.has(it.id)).forEach(revoke)
      return prev.filter((it) => !drop.has(it.id))
    })
    toast.success(`Removed ${plural(drop.size, "duplicate")}`)
  }, [])

  const convertOne = useCallback(
    async (id: string) => {
      const item = itemsRef.current.find((it) => it.id === id)
      if (!item) return
      const opts = optionsRef.current
      const key = jobKey(item, opts)
      // The background estimate is a real conversion, so reuse it when it's up to date.
      let result = item.prepared?.key === key ? item.prepared.result : undefined
      if (!result) {
        patch(id, { status: "converting", error: undefined })
        try {
          result = await convert(await getCanvas(item), item.outputFormat, opts)
        } catch (e) {
          patch(id, { status: "error", error: message(e, "Conversion failed") })
          return
        }
      }
      patch(id, { status: "done", prepared: { key, result }, result: { ...result, url: URL.createObjectURL(result.blob) } })
    },
    [getCanvas, patch],
  )

  const convertAll = useCallback(async () => {
    const ids = itemsRef.current.filter((it) => it.status === "ready").map((it) => it.id)
    for (const id of ids) await convertOne(id)
  }, [convertOne])

  return { items, options, addFiles, setOutput, setAllOutputs, updateOptions, remove, removeDuplicates, clear, convertOne, convertAll }
}
