---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

# Surface: converter page (src/App.tsx)

Mode: Operate (the visitor completes a conversion). Public visitors from search, often on a phone, one-off job.
Job: add files, choose a format, convert, download. Privacy promise stays prominent.
Constraints: keep every existing function (paste, drop, picker, per-file format, convert all, settings, estimates, ZIP, document extraction). Remove clutter; mobile first-class.

## Direction contract

THESIS: Every file is a folder in a stack, wearing an index tab in its format's colour; choosing a format re-tabs it, converting stamps it. Refuses the category default of a centered hero over a giant dashed box with icon-tile feature cards.

OWN-WORLD: Cool file-cabinet grey ground (#E4E6E1), folder card stock (#F6F7F3), ink (#1B1D1F), 1px hairlines (#C6C9C2). Colour belongs to format codes only: JPG brick, PNG blue, WEBP green, AVIF violet, GIF amber, ICO rose, TIFF slate, SVG teal, BMP umber. A green outlined rubber stamp marks on-device and done. Figtree for words, JetBrains Mono for sizes, dimensions and format codes, tabular figures with signed deltas. Size drawn as bars whose length is true to bytes. Visitor thumbnails are the only photographic colour.

STORY: The visitor sees in one glance that this converts images on their device, drops or picks a file, sees its tab and the size it will become, changes the tab if needed, converts, downloads.

FIRST VIEWPORT: Desktop: 56px top bar with wordmark left and the on-device stamp right. Two columns: left 420px headline, one-line lede, drop tray with Choose files (primary, ink) and Paste, format tab legend; right the file stack (header: count, Convert all to, Settings, Clear; rows: thumb, name and meta, size bars, from-tab to to-tab select, action; footer: total, ZIP, Convert). Empty stack shows the three steps. Mobile: headline, tray, stack stacked; primary action reachable without scrolling past settings.

FORM: Index Tabs, position 5 of the grounded list (office filing stationery). seed:bb1f0a2a193c5658. Raises: exact-length size bars (labanotation), hairline grid (design annual), tabular signed deltas (exposure record), thumbnails as the only photographic colour (streaming wall). Signature move: the output format select is the coloured tab itself; motion: the DONE stamp lands once per converted file.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
