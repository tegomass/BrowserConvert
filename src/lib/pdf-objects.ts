import { PDFArray, PDFDict, PDFInvalidObject, PDFName, PDFRef, PDFStream, type PDFContext, type PDFObject } from "pdf-lib"

// Helpers to follow the objects a PDF is made of.

export const name = (s: string) => PDFName.of(s)

/** An object pdf-lib couldn't parse, with one character per byte. */
export function rawText(o: PDFInvalidObject) {
  const bytes = new Uint8Array(o.sizeInBytes())
  o.copyBytesInto(bytes, 0)
  return Array.from(bytes, (b) => String.fromCharCode(b)).join("")
}

/** A reference to another object, as it's written in the file. */
export const REFERENCE = /(\d+)\s+(\d+)\s+R\b/g

/** The references written in an object pdf-lib couldn't parse, so what it points to is kept. */
const refsIn = (o: PDFInvalidObject) => [...rawText(o).matchAll(REFERENCE)].map((m) => PDFRef.of(Number(m[1]), Number(m[2])))

/** Everything the document uses, starting from the given objects. `onDict` can remove entries before they are followed. */
export function usedRefs(context: PDFContext, from: (PDFObject | undefined)[], onDict?: (dict: PDFDict) => void) {
  const used = new Set<PDFRef>()
  const queue = [...from]
  while (queue.length) {
    const obj = queue.pop()
    if (obj instanceof PDFRef) {
      if (used.has(obj)) continue
      used.add(obj)
      queue.push(context.lookup(obj))
    } else if (obj instanceof PDFArray) {
      for (const item of obj.asArray()) queue.push(item)
    } else if (obj instanceof PDFInvalidObject) {
      for (const ref of refsIn(obj)) queue.push(ref)
    } else if (obj instanceof PDFDict || obj instanceof PDFStream) {
      const dict = obj instanceof PDFStream ? obj.dict : obj
      onDict?.(dict)
      for (const [, value] of dict.entries()) queue.push(value)
    }
  }
  return used
}
