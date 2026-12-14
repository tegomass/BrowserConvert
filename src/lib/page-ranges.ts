/**
 * Parses "1-3, 5, 8-" into groups of 0-based page indexes. An open end runs to the last page.
 * Throws with a readable message on invalid input.
 */
export function parseRanges(text: string, total: number): number[][] {
  const parts = text.split(/[,;]/).map((s) => s.trim()).filter(Boolean)
  if (!parts.length) throw new Error("Enter at least one page or range")
  return parts.map((part) => {
    const m = part.match(/^(\d*)\s*(?:-\s*(\d*))?$/)
    if (!m || (!m[1] && !m[2])) throw new Error(`"${part}" isn't a page or range`)
    const isRange = part.includes("-")
    const from = m[1] ? Number(m[1]) : 1
    const to = isRange ? (m[2] ? Number(m[2]) : total) : from
    if (from < 1 || to > total || from > to) throw new Error(`"${part}" is outside pages 1–${total}`)
    return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i)
  })
}
