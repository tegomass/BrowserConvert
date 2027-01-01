import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFRef, PDFString, type PDFObject, type PDFPage } from "pdf-lib"
import { describe, expect, test } from "vitest"
import { openPdf } from "@/lib/pdf"
import { fillForm, merge, organize, readForm, split } from "@/lib/pdf-tools"
import { contentOf, difference, name, pdfFile, saveDoc, toBytes, view } from "./helpers"

const SIZES = [300, 320, 340]

/** Three pages that lead to each other in the ways a PDF can. Texts of page 2 start with "two". */
async function documentWithEverything(prefix = "") {
  const doc = await PDFDocument.create()
  const { context, catalog } = doc
  const pages = SIZES.map((size, i) => {
    const page = doc.addPage([size, 400])
    page.drawText(`${prefix}${["one", "two", "three"][i]}-text`, { x: 20, y: 350 })
    return page
  })
  const [one, two, three] = pages
  doc.setTitle(`${prefix}Report`)
  doc.setAuthor("Ada")

  const form = doc.getForm()
  const field = (key: string, value: string, on: PDFPage[]) => {
    const f = form.createTextField(key)
    f.setText(value)
    on.forEach((page, i) => f.addToPage(page, { x: 20, y: 250 - i * 40, width: 150, height: 20 }))
  }
  field("person.first", `${prefix}one-value`, [one])
  field("two-field", "two-value", [two])
  field("shared", "shared-value", [one, two])
  form.createCheckBox("agree").addToPage(three, { x: 20, y: 200, width: 15, height: 15 })

  // A link to each page: directly, by name and by page number.
  const link = (from: PDFPage, target: PDFObject, y: number) =>
    from.node.addAnnot(context.register(context.obj({ Type: "Annot", Subtype: "Link", Rect: [200, y, 250, y + 20], A: { S: "GoTo", D: target } })))
  link(one, context.obj([two.ref, "Fit"]), 300)
  link(one, PDFString.of("third"), 270)
  link(three, context.obj([0, "Fit"]), 300)
  link(two, context.obj([three.ref, "Fit"]), 300)

  const root = context.nextRef()
  const bookmark = (title: string, parent: PDFRef, dest: PDFObject | undefined) => {
    const item = context.obj({ Title: PDFHexString.fromText(title), Parent: parent })
    if (dest) item.set(name("Dest"), dest)
    return [context.register(item), item] as const
  }
  const chain = (parent: PDFDict, items: (readonly [PDFRef, PDFDict])[]) => {
    items.forEach(([, item], i) => {
      if (i) item.set(name("Prev"), items[i - 1][0])
      if (i < items.length - 1) item.set(name("Next"), items[i + 1][0])
    })
    parent.set(name("First"), items[0][0])
    parent.set(name("Last"), items.at(-1)![0])
    parent.set(name("Count"), context.obj(items.length))
  }
  const top = [bookmark("Start", root, context.obj([one.ref, "Fit"])), bookmark("two-chapter", root, context.obj([two.ref, "Fit"])), bookmark("two-only", root, undefined)]
  chain(top[1][1], [bookmark("two-section", top[1][0], context.obj([two.ref, "Fit"])), bookmark("End", top[1][0], PDFString.of("third"))])
  chain(top[2][1], [bookmark("two-more", top[2][0], context.obj([two.ref, "Fit"]))])
  const outlines = context.obj({ Type: "Outlines" })
  chain(outlines, top)
  context.assign(root, outlines)
  catalog.set(name("Outlines"), root)

  await doc.attach(toBytes(`${prefix}attached`), "note.txt")
  await doc.flush()
  catalog.lookup(name("Names"), PDFDict).set(name("Dests"), context.obj({ Names: [PDFString.of("second"), [two.ref, "Fit"], PDFString.of("third"), [three.ref, "Fit"]] }))
  catalog.set(name("StructTreeRoot"), context.register(context.obj({ Type: "StructTreeRoot", K: { S: "P", Pg: two.ref, ActualText: PDFString.of("two-tag") } })))
  return saveDoc(doc)
}

/** What a PDF reader finds in the file besides its pages. Links and bookmarks are shown with the page they lead to. */
async function facts(file: Blob) {
  const { doc, close } = await openPdf(pdfFile(file))
  const pageOf = async (dest: unknown) => {
    const position = typeof dest === "string" ? await doc.getDestination(dest) : (dest as unknown[] | null)
    if (!position) return null
    return typeof position[0] === "number" ? position[0] + 1 : (await doc.getPageIndex(position[0] as never)) + 1
  }
  type Item = Awaited<ReturnType<typeof doc.getOutline>>[number]
  const outline = async (items: Item[]): Promise<string[]> =>
    (await Promise.all(items.map(async (item) => [`${item.title}:${await pageOf(item.dest)}`, ...(await outline(item.items)).map((t) => `> ${t}`)]))).flat()
  const sizes: number[] = []
  const links: (number | null)[][] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    sizes.push(page.getViewport({ scale: 1 }).width)
    const annotations = (await page.getAnnotations()) as { subtype: string; dest?: unknown }[]
    links.push(await Promise.all(annotations.filter((a) => a.subtype === "Link").map((a) => pageOf(a.dest ?? null))))
  }
  const saved = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false })
  const attached = saved.catalog.lookupMaybe(name("Names"), PDFDict)?.lookupMaybe(name("EmbeddedFiles"), PDFDict)?.lookupMaybe(name("Names"), PDFArray)?.asArray() ?? []
  const result = {
    sizes,
    links,
    bookmarks: await outline((await doc.getOutline()) ?? []),
    title: saved.getTitle(),
    author: saved.getAuthor(),
    fields: Object.fromEntries((await readForm(pdfFile(file))).map((f) => [f.name, f.value])),
    attachments: attached.filter((_, i) => i % 2 === 0).map((key) => (key as PDFString | PDFHexString).decodeText()),
    tags: saved.catalog.has(name("StructTreeRoot")),
  }
  await close()
  return result
}

const page = (index: number, rotation = 0) => ({ index, rotation })

describe("Organize pages", () => {
  test("keeps everything else when pages are only moved and turned", async () => {
    const file = await documentWithEverything()
    const before = await facts(file)
    expect(before).toMatchObject({ sizes: SIZES, links: [[2, 3], [3], [1]], bookmarks: ["Start:1", "two-chapter:2", "> two-section:2", "> End:3", "two-only:null", "> two-more:2"], tags: true })
    const after = await facts(await organize(file, [page(2), page(0, 90), page(1)]))
    expect(after).toEqual({
      ...before,
      sizes: [340, 400, 320],
      links: [[2], [3, 1], [1]],
      bookmarks: ["Start:2", "two-chapter:3", "> two-section:3", "> End:1", "two-only:null", "> two-more:3"],
    })
  })

  test("leaves nothing of a removed page in the file, and keeps the rest", async () => {
    const file = await documentWithEverything()
    expect(await contentOf(file)).toMatch(/two-(text|value|tag|section)/)
    const result = await organize(file, [page(0), page(2)])
    expect(await contentOf(result)).not.toMatch(/two-(text|value|field|tag|section|only|more)/)
    expect(await facts(result)).toEqual({
      sizes: [300, 340],
      links: [[null, 2], [1]],
      bookmarks: ["Start:1", "two-chapter:null", "> End:2"],
      title: "Report",
      author: "Ada",
      fields: { "person.first": "one-value", shared: "shared-value", agree: false },
      attachments: ["note.txt"],
      tags: false,
    })
  })

  test("keeps the size and the look of pages that take them from the document", async () => {
    const doc = await PDFDocument.create()
    for (const text of ["first", "second"]) doc.addPage([300, 400]).drawText(text, { x: 20, y: 350 })
    await doc.flush()
    const tree = doc.catalog.Pages()
    for (const { node } of doc.getPages()) {
      for (const key of ["MediaBox", "Resources"]) {
        tree.set(name(key), node.get(name(key))!)
        node.delete(name(key))
      }
    }
    const file = await saveDoc(doc)
    const [before, after] = [await view(file), await view(await organize(file, [page(1), page(0)]))]
    expect(after.text).toBe("secondfirst")
    expect(difference(after.pages[0], before.pages[1])).toBe(0)
  })
})

describe("Split", () => {
  test("keeps the form and the bookmarks of its pages, and nothing of the others", async () => {
    const file = await documentWithEverything()
    const parts = await split(file, "every", "")
    expect(parts.map((p) => p.name)).toEqual(["test-page1.pdf", "test-page2.pdf", "test-page3.pdf"])
    const [first, second, third] = await Promise.all(parts.map((p) => facts(p.blob)))
    expect(first).toMatchObject({ sizes: [300], bookmarks: ["Start:1"], fields: { "person.first": "one-value", shared: "shared-value" }, attachments: [], title: "Report" })
    expect(second).toMatchObject({ sizes: [320], bookmarks: ["two-chapter:1", "> two-section:1", "two-only:null", "> two-more:1"], fields: { "two-field": "two-value", shared: "shared-value" } })
    expect(third).toMatchObject({ sizes: [340], bookmarks: ["two-chapter:null", "> End:1"], fields: { agree: false } })
    expect(await contentOf(parts[0].blob)).not.toMatch(/two-|three-|attached/)
    expect(await contentOf(parts[2].blob)).not.toMatch(/two-(text|value|field|tag|section)|one-|attached/)
  })

  test("can repeat a page", async () => {
    const [{ blob }] = await split(await documentWithEverything(), "extract", "1, 3, 1")
    const { pages } = await view(blob)
    expect((await facts(blob)).sizes).toEqual([300, 340, 300])
    expect(difference(pages[0], pages[2])).toBe(0)
  })
})

describe("Merge", () => {
  test("joins forms, bookmarks, links and attachments, and keeps the first file's properties", async () => {
    const merged = await merge([await documentWithEverything("a-"), await documentWithEverything("b-")])
    expect(await facts(merged)).toEqual({
      sizes: [...SIZES, ...SIZES],
      links: [[2, 3], [3], [1], [5, 6], [6], [4]],
      bookmarks: [
        ...["Start:1", "two-chapter:2", "> two-section:2", "> End:3", "two-only:null", "> two-more:2"],
        ...["Start:4", "two-chapter:5", "> two-section:5", "> End:6", "two-only:null", "> two-more:5"],
      ],
      title: "a-Report",
      author: "Ada",
      fields: {
        ...{ "person.first": "a-one-value", "two-field": "two-value", shared: "shared-value", agree: false },
        ...{ "person (2).first": "b-one-value", "two-field (2)": "two-value", "shared (2)": "shared-value", "agree (2)": false },
      },
      attachments: ["note.txt", "note.txt (2)"],
      tags: false,
    })
    expect(await contentOf(merged)).toContain("b-attached")
  })

  test("gives a form that can still be filled, each copy on its own", async () => {
    const file = await documentWithEverything()
    const filled = await fillForm(pdfFile(await merge([file, file])), { "person (2).first": "changed", "agree (2)": true }, false)
    expect((await facts(filled)).fields).toMatchObject({ "person.first": "one-value", "person (2).first": "changed", agree: false, "agree (2)": true })
  })

  test("adds a form, bookmarks and attachments to a file without any", async () => {
    const plain = await PDFDocument.create()
    plain.addPage([200, 200])
    const { sizes, bookmarks, fields, attachments } = await facts(await merge([await saveDoc(plain), await documentWithEverything()]))
    expect(sizes).toEqual([200, ...SIZES])
    expect(bookmarks).toEqual(["Start:2", "two-chapter:3", "> two-section:3", "> End:4", "two-only:null", "> two-more:3"])
    expect(Object.keys(fields)).toHaveLength(4)
    expect(attachments).toEqual(["note.txt"])
  })
})
