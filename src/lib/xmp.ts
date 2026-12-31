import type { Metadata } from "./pdf-tools"

// Reads and updates the XMP block of a PDF: an XML copy of the document properties that many apps show first.

const RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#"
const DC = "http://purl.org/dc/elements/1.1/"
const XMP = "http://ns.adobe.com/xap/1.0/"
const PDF = "http://ns.adobe.com/pdf/1.3/"
const XML = "http://www.w3.org/XML/1998/namespace"

interface Property {
  ns: string
  name: string
  /** How XMP stores the value: one text per language, an ordered or an unordered list. Plain text when not set. */
  container?: "Alt" | "Seq" | "Bag"
  /** Names the first XMP versions used for the same value. */
  old?: [ns: string, name: string][]
  /** Only updated when the file already has it. */
  optional?: boolean
}

const PROPERTIES: (Property & { field: keyof Metadata })[] = [
  { field: "title", ns: DC, name: "dc:title", container: "Alt", old: [[PDF, "Title"], [XMP, "Title"]] },
  { field: "author", ns: DC, name: "dc:creator", container: "Seq", old: [[PDF, "Author"], [XMP, "Author"]] },
  { field: "subject", ns: DC, name: "dc:description", container: "Alt", old: [[PDF, "Subject"], [XMP, "Description"]] },
  { field: "keywords", ns: PDF, name: "pdf:Keywords", old: [[XMP, "Keywords"]] },
  { field: "keywords", ns: DC, name: "dc:subject", container: "Bag", optional: true },
  { field: "creator", ns: XMP, name: "xmp:CreatorTool", old: [[PDF, "Creator"]] },
  { field: "producer", ns: PDF, name: "pdf:Producer" },
]

const MODIFIED: Property[] = [
  { ns: XMP, name: "xmp:ModifyDate", old: [[PDF, "ModDate"]] },
  { ns: XMP, name: "xmp:MetadataDate", optional: true },
]

/** The XML document and the elements that hold the properties, or null when the block isn't valid XMP. */
function parse(bytes: Uint8Array) {
  const encoding = bytes[0] === 0xfe || bytes[0] === 0 ? "utf-16be" : bytes[0] === 0xff || bytes[1] === 0 ? "utf-16le" : "utf-8"
  const text = new TextDecoder(encoding).decode(bytes)
  const xml = new DOMParser().parseFromString(text.slice(text.indexOf("<"), text.lastIndexOf(">") + 1), "application/xml")
  if (xml.getElementsByTagName("parsererror").length) return null
  const root = xml.getElementsByTagNameNS(RDF, "RDF")[0]
  const groups = root ? [...root.children].filter((e) => e.namespaceURI === RDF && e.localName === "Description") : []
  return groups.length ? { xml, groups } : null
}

/** Every place that holds the property: XMP allows both child elements and attributes. */
function find(groups: Element[], { ns, name, old = [] }: Property): (Element | Attr)[] {
  const names: [string, string][] = [[ns, name.split(":")[1]], ...old]
  return names.flatMap(([uri, local]) =>
    groups.flatMap((g) => [g.getAttributeNodeNS(uri, local) ?? [], [...g.children].filter((e) => e.namespaceURI === uri && e.localName === local)].flat()),
  )
}

function valueOf(node: Element | Attr, container?: Property["container"]) {
  if (!(node instanceof Element)) return node.value.trim()
  const items = [...node.getElementsByTagNameNS(RDF, "li")]
  const text = (e?: Element) => e?.textContent?.trim() ?? ""
  if (!items.length) return text(node)
  if (container === "Seq" || container === "Bag") return items.map(text).filter(Boolean).join(container === "Seq" ? "; " : ", ")
  return text(items.find((e) => e.getAttributeNS(XML, "lang") === "x-default") ?? items[0])
}

const words = (list: string) => list.split(/[\s,;]+/).filter(Boolean).join(" ")

function isSame(a: string, b: string, container?: Property["container"]) {
  return container === "Seq" || container === "Bag" ? words(a) === words(b) : a === b
}

function put(xml: XMLDocument, groups: Element[], property: Property, value: string) {
  const { ns, name, container, optional } = property
  const found = find(groups, property)
  if (!found.length && (!value || optional)) return
  // Leave equal values alone: they can hold more, such as translations or separate authors.
  if (found.length && found.every((node) => isSame(valueOf(node, container), value, container))) return

  const group = groups.find((g) => found.some((node) => (node instanceof Element ? node.parentNode : node.ownerElement) === g)) ?? groups[0]
  for (const node of found) {
    if (node instanceof Element) node.remove()
    else node.ownerElement?.removeAttributeNode(node)
  }
  if (!value) return

  const element = xml.createElementNS(ns, name)
  if (container) {
    const list = element.appendChild(xml.createElementNS(RDF, `rdf:${container}`))
    const items = container === "Bag" ? value.split(/[,;]/).map((v) => v.trim()).filter(Boolean) : [value]
    for (const text of items) {
      const item = xml.createElementNS(RDF, "rdf:li")
      if (container === "Alt") item.setAttributeNS(XML, "xml:lang", "x-default")
      item.textContent = text
      list.appendChild(item)
    }
  } else element.textContent = value
  group.append(element)
}

/** The document properties found in an XMP block. */
export function readXmp(bytes: Uint8Array): Partial<Metadata> {
  const parsed = parse(bytes)
  const meta: Partial<Metadata> = {}
  if (!parsed) return meta
  for (const property of PROPERTIES) {
    for (const node of find(parsed.groups, property)) meta[property.field] ||= valueOf(node, property.container)
  }
  return meta
}

/** The XMP block with new document properties and everything else kept, or null when it isn't valid XMP. */
export function updateXmp(bytes: Uint8Array, meta: Metadata, modified: Date): Uint8Array | null {
  const parsed = parse(bytes)
  if (!parsed) return null
  const { xml, groups } = parsed
  for (const property of PROPERTIES) put(xml, groups, property, meta[property.field].trim())
  for (const property of MODIFIED) put(xml, groups, property, `${modified.toISOString().slice(0, 19)}Z`)
  // The text is now UTF-8, so drop a declaration that could name another encoding.
  return new TextEncoder().encode(new XMLSerializer().serializeToString(xml).replace(/^<\?xml\s[^>]*\?>\s*/, ""))
}
