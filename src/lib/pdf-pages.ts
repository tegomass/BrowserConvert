import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFInvalidObject,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFPageLeaf,
  PDFPageTree,
  PDFRawStream,
  PDFRef,
  PDFString,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from "pdf-lib"
import { name, rawText, REFERENCE, usedRefs } from "./pdf-objects"

// Removes, reorders and joins pages in the original document instead of copying them into a new one, so that forms,
// bookmarks, attachments and properties stay. The other way round, nothing may lead to a removed page any more:
// it would stay in the file, unseen.

export interface PageRef {
  /** 0-based page index. */
  index: number
  /** Extra clockwise rotation in degrees (0, 90, 180, 270). */
  rotation: number
}

const isText = (o: unknown): o is PDFString | PDFHexString => o instanceof PDFString || o instanceof PDFHexString

const arrayAt = (dict: PDFDict, key: string) => {
  const value = dict.lookup(name(key))
  return value instanceof PDFArray ? value : undefined
}

const dictAt = (dict: PDFDict, key: string) => {
  const value = dict.lookup(name(key))
  return value instanceof PDFDict ? value : undefined
}

// ---------- pages ----------

function pageAt(context: PDFContext, ref: PDFRef) {
  const page = context.lookup(ref)
  if (!(page instanceof PDFPageLeaf)) throw new Error("This file isn't a readable PDF")
  return page
}

function pageRefs({ catalog }: PDFDocument) {
  const refs: PDFRef[] = []
  catalog.Pages().traverse((node, ref) => {
    if (node instanceof PDFPageLeaf) refs.push(ref)
  })
  return refs
}

/** Gives a page its own copy of what it takes from the page tree, such as its size, so it can move to another tree. */
function detachPage(page: PDFPageLeaf) {
  for (const key of PDFPageLeaf.InheritableEntries) {
    const value = page.getInheritableAttribute(name(key))
    if (value) page.set(name(key), value)
  }
}

/** Makes these the pages of the document. They must be detached. */
function setPages({ catalog, context }: PDFDocument, pages: PDFRef[]) {
  const tree = PDFPageTree.withContext(context)
  const ref = context.register(tree)
  for (const page of pages) {
    tree.Kids().push(page)
    pageAt(context, page).setParent(ref)
  }
  tree.set(name("Count"), PDFNumber.of(pages.length))
  catalog.set(name("Pages"), ref)
  catalog.delete(name("PageLabels")) // They number the pages by position.
}

const annotations = (page: PDFPageLeaf) => page.Annots()?.asArray() ?? []

// ---------- links ----------

/** The names and values of a name tree, such as the list of attachments. */
function nameTree(node: PDFObject | undefined, seen = new Set<PDFObject>()): [PDFString | PDFHexString, PDFObject][] {
  if (!(node instanceof PDFDict) || seen.has(node)) return []
  seen.add(node)
  const entries: [PDFString | PDFHexString, PDFObject][] = []
  const names = arrayAt(node, "Names")
  for (let i = 0; names && i + 1 < names.size(); i += 2) {
    const key = names.lookup(i)
    if (isText(key)) entries.push([key, names.get(i + 1)])
  }
  const kids = arrayAt(node, "Kids")
  for (let i = 0; kids && i < kids.size(); i++) entries.push(...nameTree(kids.lookup(i), seen))
  return entries
}

/** Where a link, a bookmark or an action leads: the position in the document, or the name it has there. */
function destination(dict: PDFDict) {
  const own = dict.lookup(name("Dest"))
  if (own) return own
  const action = dictAt(dict, "A") ?? dict
  return action.lookup(name("S")) === name("GoTo") ? action.lookup(name("D")) : undefined
}

/** The page that a link, a bookmark or an action leads to. Undefined when it leads somewhere else. */
function targetPage(dict: PDFDict) {
  const to = destination(dict)
  return to instanceof PDFArray && to.size() ? to.get(0) : undefined
}

/**
 * Makes links and bookmarks lead to their page directly, instead of by name or page number: another file can use
 * the same names, the list of names would lead to removed pages, and the numbers change.
 */
function simplifyLinks(doc: PDFDocument) {
  const { catalog, context } = doc
  const pages = pageRefs(doc)
  const names = new Map<string, PDFArray>()
  const add = (key: string, value: PDFObject | undefined) => {
    const to = context.lookup(value)
    const position = to instanceof PDFDict ? to.lookup(name("D")) : to
    if (position instanceof PDFArray) names.set(key, position)
  }
  const lists = dictAt(catalog, "Names")
  for (const [key, value] of dictAt(catalog, "Dests")?.entries() ?? []) add(key.decodeText(), value)
  for (const [key, value] of nameTree(lists?.lookup(name("Dests")))) add(key.decodeText(), value)
  catalog.delete(name("Dests"))
  lists?.delete(name("Dests"))

  const resolve = (dict: PDFDict, key: string) => {
    const value = dict.lookup(name(key))
    const position = isText(value) || value instanceof PDFName ? names.get(value.decodeText()) : value
    if (!(position instanceof PDFArray) || !position.size()) return
    const [first, ...rest] = position.asArray()
    const page = first instanceof PDFNumber ? pages[first.asNumber()] : undefined
    if (page || position !== value) dict.set(name(key), context.obj([page ?? first, ...rest]))
  }
  usedRefs(context, [catalog], (dict) => {
    resolve(dict, "Dest")
    if (dict.lookup(name("S")) === name("GoTo")) resolve(dict, "D")
  })
}

/** Drops the accessibility tags, which describe the document as a whole and hold text of its pages. */
function dropTags({ catalog, context }: PDFDocument) {
  catalog.delete(name("StructTreeRoot"))
  catalog.delete(name("MarkInfo"))
  // Links and bookmarks can lead to a tag as well as to a page.
  usedRefs(context, [catalog], (dict) => {
    if (dict.lookup(name("S")) === name("GoTo")) dict.delete(name("SD"))
    if (dict.has(name("Title"))) dict.delete(name("SE"))
  })
}

// ---------- bookmarks ----------

/** The bookmarks directly under another one, or under the root of the list. */
function bookmarksIn(parent: PDFDict) {
  const refs = new Set<PDFRef>()
  let ref = parent.get(name("First"))
  while (ref instanceof PDFRef && !refs.has(ref)) {
    const item = parent.context.lookup(ref)
    if (!(item instanceof PDFDict)) break
    refs.add(ref)
    ref = item.get(name("Next"))
  }
  return [...refs]
}

/** Puts bookmarks, in this order, under another one or under the root of the list. */
function setBookmarks(context: PDFContext, parentRef: PDFRef, refs: PDFRef[]) {
  const parent = context.lookup(parentRef, PDFDict)
  const count = (dict: PDFDict) => {
    const n = dict.lookup(name("Count"))
    return n instanceof PDFNumber ? n.asNumber() : 0
  }
  const closed = count(parent) < 0
  for (const key of ["First", "Last", "Count"]) parent.delete(name(key))
  if (!refs.length) return
  let visible = refs.length
  for (const [i, ref] of refs.entries()) {
    const item = context.lookup(ref, PDFDict)
    item.set(name("Parent"), parentRef)
    for (const [key, other] of [["Prev", refs[i - 1]], ["Next", refs[i + 1]]] as const) {
      if (other) item.set(name(key), other)
      else item.delete(name(key))
    }
    visible += Math.max(0, count(item))
  }
  parent.set(name("First"), refs[0])
  parent.set(name("Last"), refs[refs.length - 1])
  parent.set(name("Count"), PDFNumber.of(closed ? -visible : visible))
}

/** The root of the bookmarks, as a reference. */
function bookmarkRoot({ catalog, context }: PDFDocument) {
  const root = catalog.get(name("Outlines"))
  if (!(catalog.lookup(name("Outlines")) instanceof PDFDict)) return
  if (root instanceof PDFRef) return root
  const ref = context.register(root!)
  catalog.set(name("Outlines"), ref)
  return ref
}

/** Removes the bookmarks that don't lead to one of these pages. */
function keepBookmarks(doc: PDFDocument, pages: Set<PDFObject>) {
  const { catalog, context } = doc
  const root = bookmarkRoot(doc)
  if (!root) return
  const seen = new Set<PDFRef>()
  const keep = (ref: PDFRef): boolean => {
    if (seen.has(ref)) return false // A damaged list can lead back to itself.
    seen.add(ref)
    const item = context.lookup(ref, PDFDict)
    const before = bookmarksIn(item)
    const inside = before.filter(keep)
    if (inside.length < before.length) setBookmarks(context, ref, inside)
    if (!destination(item)) return inside.length > 0 || !before.length
    const page = targetPage(item)
    if (page && pages.has(page)) return true
    // Only here for the bookmarks inside it.
    item.delete(name("Dest"))
    item.delete(name("A"))
    return inside.length > 0
  }
  const left = bookmarksIn(context.lookup(root, PDFDict)).filter(keep)
  setBookmarks(context, root, left)
  if (!left.length) catalog.delete(name("Outlines"))
}

// ---------- forms ----------

/** Removes the form fields that were only on removed pages, and adds them to what is gone. */
function keepFields({ catalog, context }: PDFDocument, kept: Set<PDFObject>, gone: Set<PDFRef>) {
  const form = dictAt(catalog, "AcroForm")
  const fields = form && arrayAt(form, "Fields")
  if (!fields) return
  const seen = new Set<PDFObject>()
  const keep = (ref: PDFObject): boolean => {
    if (kept.has(ref)) return true
    const field = context.lookup(ref)
    if (!(field instanceof PDFDict) || seen.has(field)) return false
    seen.add(field)
    const parts = arrayAt(field, "Kids")?.asArray() ?? []
    const left = parts.filter(keep)
    const page = field.get(name("P"))
    const isGone = parts.length ? !left.length : (ref instanceof PDFRef && gone.has(ref)) || (page instanceof PDFRef && gone.has(page))
    if (isGone && ref instanceof PDFRef) gone.add(ref)
    else if (left.length < parts.length) field.set(name("Kids"), context.obj(left))
    return !isGone
  }
  form.set(name("Fields"), context.obj(fields.asArray().filter(keep)))
  const order = arrayAt(form, "CO")
  if (order) form.set(name("CO"), context.obj(order.asArray().filter((ref) => !gone.has(ref as PDFRef))))
}

/** Adds the form of another document. A field whose name is taken gets a number: fields with the same name share their value. */
function addForm({ catalog, context }: PDFDocument, added: PDFDict, copy: <T extends PDFObject>(o: T) => T) {
  const form = dictAt(catalog, "AcroForm")
  if (!form) {
    catalog.set(name("AcroForm"), context.register(copy(added)))
    return
  }
  const fields = arrayAt(form, "Fields") ?? context.obj([])
  form.set(name("Fields"), fields)
  const nameOf = (ref: PDFObject) => {
    const field = context.lookup(ref)
    const text = field instanceof PDFDict && field.lookup(name("T"))
    return isText(text) ? text.decodeText() : undefined
  }
  const taken = new Set(fields.asArray().map(nameOf))
  for (const ref of arrayAt(added, "Fields")?.asArray().map(copy) ?? []) {
    const field = context.lookup(ref)
    if (!(field instanceof PDFDict)) continue
    // Defaults of the whole form, which can differ between the documents.
    for (const key of ["DA", "Q"]) {
      const value = added.get(name(key))
      if (value && !field.has(name(key))) field.set(name(key), copy(value))
    }
    const own = nameOf(ref)
    if (own !== undefined) {
      let unique = own
      for (let n = 2; taken.has(unique); n++) unique = `${own} (${n})`
      if (unique !== own) field.set(name("T"), PDFHexString.fromText(unique))
      taken.add(unique)
    }
    fields.push(ref)
  }

  // Fonts and other resources the fields are drawn with.
  const resources = dictAt(form, "DR") ?? context.obj({})
  form.set(name("DR"), resources)
  for (const [kind, value] of dictAt(added, "DR")?.entries() ?? []) {
    const more = added.context.lookup(value)
    const existing = resources.lookup(kind)
    if (!existing) resources.set(kind, copy(value))
    else if (more instanceof PDFDict && existing instanceof PDFDict) for (const [key, item] of more.entries()) if (!existing.has(key)) existing.set(key, copy(item))
  }
  const order = [...(arrayAt(form, "CO")?.asArray() ?? []), ...(arrayAt(added, "CO")?.asArray().map(copy) ?? [])]
  if (order.length) form.set(name("CO"), context.obj(order))
  if (added.lookup(name("NeedAppearances")) === PDFBool.True) form.set(name("NeedAppearances"), PDFBool.True)
}

/** XFA is a second version of a form, with its own pages and values, that would no longer match. */
const dropXfa = ({ catalog }: PDFDocument) => dictAt(catalog, "AcroForm")?.delete(name("XFA"))

// ---------- attachments ----------

export function dropAttachments({ catalog }: PDFDocument) {
  dictAt(catalog, "Names")?.delete(name("EmbeddedFiles"))
  for (const key of ["AF", "Collection"]) catalog.delete(name(key))
}

function addAttachments({ catalog, context }: PDFDocument, added: [PDFString | PDFHexString, PDFObject][]) {
  if (!added.length) return
  const lists = dictAt(catalog, "Names") ?? context.obj({})
  catalog.set(name("Names"), lists)
  const files = new Map<string, [PDFString | PDFHexString, PDFObject]>()
  for (const [key, file] of [...nameTree(lists.lookup(name("EmbeddedFiles"))), ...added]) {
    const own = key.decodeText()
    let unique = own
    for (let n = 2; files.has(unique); n++) unique = `${own} (${n})`
    files.set(unique, [unique === own ? key : PDFHexString.fromText(unique), file])
  }
  const order = ([key]: [PDFString | PDFHexString, PDFObject]) => String.fromCharCode(...key.asBytes())
  const sorted = [...files.values()].sort((a, b) => (order(a) < order(b) ? -1 : 1))
  lists.set(name("EmbeddedFiles"), context.obj({ Names: sorted.flat() }))
}

// ---------- the tools ----------

/** Keeps only these pages, in this order. A page can come back more than once. */
export function keepPages(doc: PDFDocument, pages: PageRef[]) {
  const { catalog, context } = doc
  const all = pageRefs(doc)
  const kept = new Set<PDFRef>()
  const order = pages.map(({ index, rotation }) => {
    let ref = all[index]
    let page = pageAt(context, ref)
    detachPage(page)
    if (kept.has(ref)) {
      page = page.clone()
      ref = context.register(page)
    }
    kept.add(ref)
    const turned = page.lookup(name("Rotate"))
    if (rotation) page.set(name("Rotate"), PDFNumber.of(((turned instanceof PDFNumber ? turned.asNumber() : 0) + rotation) % 360))
    return ref
  })
  dropXfa(doc)
  if (order.length === all.length && order.every((ref, i) => ref === all[i])) return

  simplifyLinks(doc)
  const gone = new Set(all.filter((ref) => !kept.has(ref)))
  if (gone.size) {
    dropTags(doc)
    const shown = order.flatMap((ref) => annotations(pageAt(context, ref)))
    const keptParts = new Set<PDFObject>(shown)
    for (const ref of [...gone]) {
      for (const part of annotations(pageAt(context, ref))) if (part instanceof PDFRef && !keptParts.has(part)) gone.add(part)
    }
    keepFields(doc, keptParts, gone)
    keepBookmarks(doc, kept)
    for (const key of ["Threads", "PieceInfo"]) catalog.delete(name(key)) // Articles, and private data of other programs.
    const leadsNowhere = (dict: PDFDict) => gone.has(targetPage(dict) as PDFRef)
    for (const part of shown) {
      const link = context.lookup(part)
      if (!(link instanceof PDFDict) || !leadsNowhere(link)) continue
      link.delete(name("Dest"))
      link.delete(name("A"))
    }
    const start = catalog.lookup(name("OpenAction"))
    if (start instanceof PDFArray ? gone.has(start.get(0) as PDFRef) : start instanceof PDFDict && leadsNowhere(start)) catalog.delete(name("OpenAction"))
    // Whatever else points to a removed page now points to nothing, so saving drops the page.
    for (const ref of gone) context.assign(ref, PDFNull)
  }
  setPages(doc, order)
}

/** Copies objects, with everything they use, from one document to another. Returns a function that gives the copy of an object. */
function copyObjects(from: PDFContext, to: PDFContext, roots: (PDFObject | undefined)[]) {
  const refs = new Map<PDFRef, PDFRef>()
  for (const ref of usedRefs(from, roots)) refs.set(ref, to.nextRef())
  const copyDict = (dict: PDFDict) => {
    const out = dict.clone(to)
    for (const [key, value] of out.entries()) out.set(key, copy(value))
    return out
  }
  const copy = <T extends PDFObject>(o: T): T => {
    let out: PDFObject = o
    if (o instanceof PDFRef) out = refs.get(o) ?? PDFNull
    else if (o instanceof PDFDict) out = copyDict(o)
    else if (o instanceof PDFArray) out = to.obj(o.asArray().map(copy))
    else if (o instanceof PDFRawStream) out = PDFRawStream.of(copyDict(o.dict), o.contents)
    else if (o instanceof PDFInvalidObject) {
      const text = rawText(o).replace(REFERENCE, (_, n, generation) => String(refs.get(PDFRef.of(Number(n), Number(generation))) ?? PDFNull))
      out = PDFInvalidObject.of(Uint8Array.from(text, (c) => c.charCodeAt(0)))
    }
    return out as T
  }
  for (const [ref, target] of refs) to.assign(target, copy(from.lookup(ref) ?? PDFNull))
  return copy
}

/** Adds the other documents to the first one, which keeps its properties. */
export function joinDocuments(doc: PDFDocument, others: PDFDocument[]) {
  if (!others.length) return
  const { catalog, context } = doc
  for (const each of [doc, ...others]) {
    simplifyLinks(each)
    dropTags(each)
    dropXfa(each)
    for (const ref of pageRefs(each)) detachPage(pageAt(each.context, ref))
  }
  const pages = pageRefs(doc)
  for (const other of others) {
    const more = pageRefs(other)
    const form = dictAt(other.catalog, "AcroForm")
    const bookmarks = dictAt(other.catalog, "Outlines")
    const files = nameTree(dictAt(other.catalog, "Names")?.lookup(name("EmbeddedFiles")))
    const copy = copyObjects(other.context, context, [...more, form, bookmarks, ...files.map(([, file]) => file)])

    pages.push(...more.map(copy))
    if (form) addForm(doc, form, copy)
    if (bookmarks) {
      const root = bookmarkRoot(doc) ?? context.register(context.obj({ Type: "Outlines" }))
      catalog.set(name("Outlines"), root)
      setBookmarks(context, root, [...bookmarksIn(context.lookup(root, PDFDict)), ...bookmarksIn(bookmarks).map(copy)])
    }
    addAttachments(doc, files.map(([key, file]) => [key, copy(file)]))
  }
  catalog.delete(name("Collection")) // Would open the list of attachments instead of the pages.
  setPages(doc, pages)
}
