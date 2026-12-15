import { digest } from "./extract-utils"

/** What we compare to tell whether two images show the same picture. */
export interface Fingerprint {
  /** SHA-256 of the decoded pixels and size: equal only for pixel-identical images. */
  exact: string
  /** Difference hash: 64 bits, one per neighbouring pair in a 9×8 grayscale thumbnail. */
  hash: [number, number]
  /** The 9×8 grayscale thumbnail itself, to tell flat images of different shades apart. */
  luma: Uint8Array
  aspect: number
}

const HASH_W = 9
const HASH_H = 8
// Bits allowed to differ between two dHashes of the same picture (re-encoded, rescaled).
const MAX_DISTANCE = 4
// Average brightness difference allowed, 0–255. Flat images all share a dHash of zeros.
const MAX_LUMA_DIFF = 12
const MAX_ASPECT_DIFF = 0.02

/** Halves the image until it's close to the target, so the final shrink doesn't skip pixels. */
function shrink(canvas: HTMLCanvasElement): HTMLCanvasElement {
  let src = canvas
  while (src.width > HASH_W * 4 || src.height > HASH_H * 4) {
    const next = document.createElement("canvas")
    next.width = Math.max(HASH_W, Math.ceil(src.width / 2))
    next.height = Math.max(HASH_H, Math.ceil(src.height / 2))
    const ctx = next.getContext("2d")!
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(src, 0, 0, next.width, next.height)
    src = next
  }
  return src
}

function grayThumb(canvas: HTMLCanvasElement): Uint8Array {
  const small = document.createElement("canvas")
  small.width = HASH_W
  small.height = HASH_H
  const ctx = small.getContext("2d", { willReadFrequently: true })!
  // Transparent areas count as white, as they'd usually be shown.
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, HASH_W, HASH_H)
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(shrink(canvas), 0, 0, HASH_W, HASH_H)
  const rgba = ctx.getImageData(0, 0, HASH_W, HASH_H).data
  const luma = new Uint8Array(HASH_W * HASH_H)
  for (let i = 0; i < luma.length; i++) luma[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2])
  return luma
}

export async function fingerprint(canvas: HTMLCanvasElement): Promise<Fingerprint> {
  const { width, height } = canvas
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height).data
  const exact = await digest(new Blob([`${width}x${height}:`, pixels]))

  const luma = grayThumb(canvas)
  const hash: [number, number] = [0, 0]
  for (let y = 0; y < HASH_H; y++) {
    for (let x = 0; x < HASH_W - 1; x++) {
      const bit = y * (HASH_W - 1) + x
      if (luma[y * HASH_W + x] < luma[y * HASH_W + x + 1]) hash[bit >> 5] |= 1 << (bit & 31)
    }
  }
  return { exact, hash, luma, aspect: width / height }
}

function popcount(n: number) {
  n -= (n >>> 1) & 0x55555555
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333)
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

/** True when two images very likely show the same picture, possibly at another size or quality. */
export function looksAlike(a: Fingerprint, b: Fingerprint) {
  if (Math.abs(a.aspect - b.aspect) / Math.max(a.aspect, b.aspect) > MAX_ASPECT_DIFF) return false
  if (popcount(a.hash[0] ^ b.hash[0]) + popcount(a.hash[1] ^ b.hash[1]) > MAX_DISTANCE) return false
  let diff = 0
  for (let i = 0; i < a.luma.length; i++) diff += Math.abs(a.luma[i] - b.luma[i])
  return diff / a.luma.length <= MAX_LUMA_DIFF
}
