import ImageTracer from "imagetracerjs"

// Tracing is CPU-heavy (seconds for large images), so it runs here instead of blocking the page.
self.onmessage = (e: MessageEvent<{ id: number; image: ImageData; options: Record<string, unknown> }>) => {
  const { id, image, options } = e.data
  try {
    self.postMessage({ id, svg: ImageTracer.imagedataToSVG(image, options) })
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
