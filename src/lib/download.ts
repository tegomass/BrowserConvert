export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Zips files, renaming duplicates as "name (1).ext". */
export async function zipFiles(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const { default: JSZip } = await import("jszip")
  const zip = new JSZip()
  const used = new Map<string, number>()
  for (const f of files) {
    let name = f.name
    const n = used.get(name) ?? 0
    used.set(name, n + 1)
    if (n) name = name.replace(/(\.[^.]+)?$/, ` (${n})$1`)
    zip.file(name, f.blob)
  }
  return zip.generateAsync({ type: "blob" })
}
