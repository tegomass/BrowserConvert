import { PDFDocument, PDFString } from "pdf-lib"
import { describe, expect, test } from "vitest"
import { compress, deleteMetadata, fillForm, findMetadata, loadPdf, merge, readForm, readMetadata, split, stamp, writeMetadata } from "@/lib/pdf-tools"
import {
  cityForm,
  contentOf,
  difference,
  filledBefore,
  imagesIn,
  name,
  pdfFile,
  photo,
  photosPdf,
  pixels,
  protectedPdf,
  savedTwice,
  twoIndexes,
  view,
  withProfile,
} from "./helpers"

const NOTHING = { properties: [], xmp: 0, photos: 0, appData: 0, leftovers: 0, oldContent: 0 }
const RICH_TEXT = 1 << 25

const changeAuthor = async (file: File) => writeMetadata(file, { ...(await readMetadata(file)), author: "New Name" })

/** The formatted copy of the city and its plain value, read back from a saved file. */
async function cityField(file: Blob) {
  const field = (await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false })).getForm().getTextField("city")
  return { value: field.getText(), formatted: field.acroField.dict.has(name("RV")) }
}

describe("opening a PDF", () => {
  test("says when it's protected", async () => {
    const files = [await protectedPdf(), await protectedPdf({ unreadable: true }), twoIndexes("table", "/Encrypt 5 0 R"), twoIndexes("stream", "/Encrypt 5 0 R")]
    for (const file of files) await expect(loadPdf(file)).rejects.toThrow("This PDF is protected, so it can't be edited here")
  })

  test("says when it isn't a PDF", async () => {
    await expect(loadPdf(new Blob(["Just some text"]))).rejects.toThrow("This file isn't a readable PDF")
  })
})

describe("values of earlier saves", () => {
  const tools: Record<string, (file: File) => Promise<Blob>> = {
    Compress: async (f) => (await compress(f, { quality: 0.6, maxSide: 1000 })).blob,
    "Watermark & page numbers": (f) => stamp(f, { watermark: { text: "DRAFT", size: 40, opacity: 0.2, color: "#dc2626", diagonal: true } }),
    "Fill a form": (f) => fillForm(f, { city: "Lyon" }, false),
    "Fill a form, flattened": (f) => fillForm(f, { city: "Lyon" }, true),
    "Edit properties": changeAuthor,
    "Delete metadata": deleteMetadata,
    Merge: (f) => merge([f, f]),
    Split: async (f) => (await split(f, "every", "1"))[0].blob,
  }

  test("are in the test file", async () => {
    expect(await contentOf(await savedTwice())).toContain("OLDVALUE")
  })

  test.each(Object.entries(tools))("%s leaves none in the file", async (_, run) => {
    const result = await run(await savedTwice())
    expect(await contentOf(result)).not.toContain("OLDVALUE")
    expect((await view(result)).text).toContain("Visible page text")
  })
})

describe("Delete metadata", () => {
  test("finds and deletes everything, and keeps the pages and the form", async () => {
    const file = await savedTwice()
    const found = await findMetadata(file)
    expect(found.properties.map((p) => p.name)).toEqual(["Title", "Author", "Company", "CreationDate"])
    expect(found).toMatchObject({ xmp: 1, appData: 1, leftovers: 2, id: "53454352455449443132333435363738" })

    const clean = pdfFile(await deleteMetadata(file))
    expect(await contentOf(clean)).not.toMatch(/SECRET|xmpmeta|PieceInfo|pdf-lib/)
    expect(await findMetadata(clean)).toEqual(NOTHING)
    expect((await readForm(clean))[0].value).toBe("Paris")
    const [before, after] = [await view(file), await view(clean)]
    expect(after.hasXmp).toBe(false)
    expect(after.text).toBe(before.text)
    expect(difference(before.pages[0], after.pages[0])).toBe(0)
  })

  test("deletes the EXIF data of photos without changing the picture", async () => {
    const file = await photosPdf([await photo(6), await photo()])
    expect(await contentOf(file)).toContain("SECRETCAM")
    expect((await findMetadata(file)).photos).toBe(1)

    const clean = pdfFile(await deleteMetadata(file))
    expect(await contentOf(clean)).not.toContain("SECRETCAM")
    expect(await findMetadata(clean)).toEqual(NOTHING)
    const [before, after] = [await view(file), await view(clean)]
    expect(after.pages.map((page, i) => difference(before.pages[i], page))).toEqual([0, 0])
  })

  test("finds replaced form values in a file without metadata", async () => {
    const file = await filledBefore()
    expect(await findMetadata(file)).toEqual({ ...NOTHING, oldContent: 2 })

    const clean = pdfFile(await deleteMetadata(file))
    expect(await contentOf(clean)).not.toContain("Zanzibar")
    expect(await findMetadata(clean)).toEqual(NOTHING)
    expect((await readForm(clean))[0].value).toBe("Lyon")
  })

  test("doesn't report unused settings or the index of a fast web view file", async () => {
    const file = await cityForm("Lyon", ({ context }) => {
      context.register(context.obj({ Linearized: 1, L: 10, H: [1, 2] }))
      context.register(context.stream("hints", { S: 36 }))
      context.register(context.obj({ Type: "ExtGState", ca: 1 }))
    })
    expect(await findMetadata(file)).toEqual(NOTHING)
  })
})

describe("Edit properties", () => {
  test("updates the properties and the XMP, and keeps the rest", async () => {
    const result = await changeAuthor(await savedTwice())
    const content = await contentOf(result)
    expect(content).not.toContain("SECRET author")
    for (const kept of ["SECRET title", "SECRET company", "uuid:keep-me"]) expect(content).toContain(kept)
    const { info } = await view(result)
    expect(info).toMatchObject({ Title: "SECRET title", Author: "New Name" })
    expect((await readMetadata(pdfFile(result))).author).toBe("New Name")
  })

  test.each(["table", "stream"] as const)("keeps the other properties of a file with two indexes (%s)", async (kind) => {
    const file = twoIndexes(kind)
    const before = (await view(file)).info
    expect(before).toMatchObject({ Title: "My title", CreationDate: "D:20200102030405Z" })

    const after = (await view(await changeAuthor(file))).info
    expect(after).toMatchObject({ Title: "My title", Author: "New Name", CreationDate: "D:20200102030405Z" })
    expect(after.Custom).toEqual(before.Custom)
  })
})

describe("Fill a form", () => {
  test.each([false, true])("leaves nothing of the previous value (flatten: %s)", async (flatten) => {
    const result = await fillForm(await cityForm("Zanzibar"), { city: "Lyon" }, flatten)
    const content = await contentOf(result)
    expect(content).not.toContain("Zanzibar")
    expect(content).toContain("Lyon")
  })

  test("deletes the formatted copy of the previous value", async () => {
    const file = await cityForm("Zanzibar", (doc) => {
      const { dict } = doc.getForm().getTextField("city").acroField
      dict.set(name("Ff"), doc.context.obj(RICH_TEXT))
      dict.set(name("RV"), PDFString.of("<body><p>Zanzibar</p></body>"))
    })
    const result = await fillForm(file, { city: "Lyon" }, false)
    expect(await contentOf(result)).not.toContain("Zanzibar")
    expect(await cityField(result)).toEqual({ value: "Lyon", formatted: false })
  })
})

describe("formatted copy of a form value", () => {
  const formWith = (flags: number) =>
    cityForm("Lyon", (doc) => {
      const { dict } = doc.getForm().getTextField("city").acroField
      dict.set(name("Ff"), doc.context.obj(flags))
      dict.set(name("RV"), PDFString.of("<body><p>Formatted</p></body>"))
    })

  test.each([
    ["Edit properties", changeAuthor],
    ["Delete metadata", deleteMetadata],
  ])("%s deletes it when it's out of use, and keeps it when it's in use", async (_, run) => {
    const old = await formWith(0)
    expect((await findMetadata(old)).oldContent).toBe(1)
    expect(await cityField(await run(old))).toEqual({ value: "Lyon", formatted: false })

    const used = await formWith(RICH_TEXT)
    expect((await findMetadata(used)).oldContent).toBe(0)
    expect(await cityField(await run(used))).toEqual({ value: "Lyon", formatted: true })
  })
})

describe("Compress", () => {
  test("keeps the colours of photos with a colour profile, which PDF readers ignore", async () => {
    const plain = await photo()
    const result = await compress(await photosPdf([withProfile(plain)]), { quality: 0.9, maxSide: null })
    expect(result.images).toBe(1)
    const [image] = await imagesIn(result.blob)
    expect(difference(await pixels(plain), await pixels(image))).toBeLessThan(6)
  })

  test("keeps photos upright, whichever way the camera was held", async () => {
    const file = await photosPdf(await Promise.all([undefined, 1, 2, 3, 4, 5, 6, 7, 8].map(photo)))
    const result = await compress(file, { quality: 0.7, maxSide: 400 })
    expect(result.images).toBe(9)
    expect(result.after).toBeLessThan(result.before / 2)
    const [before, after] = [await view(file), await view(result.blob)]
    for (const [i, page] of after.pages.entries()) expect(difference(before.pages[i], page), `photo ${i}`).toBeLessThan(12)
  })
})
