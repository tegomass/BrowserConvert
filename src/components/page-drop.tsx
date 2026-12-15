import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Logo } from "@/components/logo"

/**
 * The whole page is one drop target. Components that take files register what a drop does with
 * usePageDrop; the most recently registered one receives the files, and its label is shown in the overlay.
 */
interface Target {
  label: string
  hint?: string
  onFiles: (files: File[]) => void
}

let targets: Target[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const currentTarget = () => targets.at(-1)

/** Makes a drop anywhere on the page call onFiles, while the component is mounted and enabled. */
export function usePageDrop(onFiles: (files: File[]) => void, label: string, hint?: string, enabled = true) {
  const handler = useRef(onFiles)
  useEffect(() => {
    handler.current = onFiles
  })

  useEffect(() => {
    if (!enabled) return
    const target: Target = { label, hint, onFiles: (files) => handler.current(files) }
    targets = [...targets, target]
    emit()
    return () => {
      targets = targets.filter((t) => t !== target)
      emit()
    }
  }, [label, hint, enabled])
}

const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files")

/** Full-page overlay shown while files are dragged over the window; hands dropped files to the current target. */
export function PageDropOverlay() {
  const target = useSyncExternalStore(subscribe, currentTarget)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    // dragenter/dragleave fire for every element crossed, so count them to know when the pointer leaves the window.
    let depth = 0
    const enter = (e: DragEvent) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      depth++
      setDragging(true)
    }
    const over = (e: DragEvent) => {
      if (!carriesFiles(e)) return
      // Always cancel it, or the browser opens the file and the page is lost.
      e.preventDefault()
      e.dataTransfer!.dropEffect = currentTarget() ? "copy" : "none"
    }
    const leave = (e: DragEvent) => {
      if (!carriesFiles(e)) return
      if (--depth <= 0) {
        depth = 0
        setDragging(false)
      }
    }
    const end = () => {
      depth = 0
      setDragging(false)
    }
    const drop = (e: DragEvent) => {
      if (!carriesFiles(e)) return
      e.preventDefault()
      end()
      const files = [...(e.dataTransfer?.files ?? [])]
      if (files.length) currentTarget()?.onFiles(files)
    }
    window.addEventListener("dragenter", enter)
    window.addEventListener("dragover", over)
    window.addEventListener("dragleave", leave)
    window.addEventListener("drop", drop)
    window.addEventListener("dragend", end)
    return () => {
      window.removeEventListener("dragenter", enter)
      window.removeEventListener("dragover", over)
      window.removeEventListener("dragleave", leave)
      window.removeEventListener("drop", drop)
      window.removeEventListener("dragend", end)
    }
  }, [])

  if (!dragging || !target) return null

  return (
    <div className="drop-overlay pointer-events-none fixed inset-0 z-50 bg-background/85 backdrop-blur-[2px]" role="status" aria-live="polite">
      <svg className="absolute inset-3 h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)] overflow-visible sm:inset-5 sm:h-[calc(100%-2.5rem)] sm:w-[calc(100%-2.5rem)]" aria-hidden>
        <rect className="drop-ants" width="100%" height="100%" rx="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="10 8" />
      </svg>
      <div className="absolute inset-0 grid place-items-center p-8">
        <div className="drop-card flex flex-col items-center text-center">
          <div className="drop-bob">
            <Logo className="h-16 w-[4.7rem]" />
          </div>
          <p className="mt-5 text-2xl font-extrabold tracking-tight text-balance sm:text-[2rem]">{target.label}</p>
          {target.hint && <p className="mt-2 max-w-[44ch] text-pretty text-muted-foreground">{target.hint}</p>}
        </div>
      </div>
    </div>
  )
}
