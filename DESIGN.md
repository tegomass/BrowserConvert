---
name: BrowserConvert
description: A browser-only image converter drawn as a stack of filing folders, each wearing an index tab in its format's colour.
colors:
  cabinet-grey: "#e4e6e1"
  bar-grey: "#eef0eb"
  folder-stock: "#f6f7f3"
  popover-stock: "#fbfcf9"
  well-grey: "#eceee9"
  ink: "#1b1d1f"
  ink-on: "#ffffff"
  graphite: "#5e625a"
  hairline: "#d7dad3"
  border-grey: "#c6c9c2"
  field-grey: "#9da197"
  bar-original: "#7d8278"
  stamp-green: "#17794f"
  error-red: "#b3261e"
  dark-cabinet: "#161816"
  dark-bar: "#1b1d1b"
  dark-folder: "#1e201e"
  dark-popover: "#232622"
  dark-well: "#262925"
  dark-ink: "#eceee8"
  dark-graphite: "#a3a89f"
  dark-hairline: "#2c2f2b"
  dark-border: "#343832"
  dark-field: "#4a4f48"
  dark-bar-original: "#80867c"
  dark-stamp-green: "#4cc38a"
  dark-error-red: "#f2786c"
  format-jpg: "#c23a22"
  format-png: "#2563c9"
  format-webp: "#167a51"
  format-avif: "#7449cf"
  format-gif: "#e8a317"
  format-ico: "#bf3a6e"
  format-tiff: "#56667a"
  format-svg: "#0b7a7a"
  format-bmp: "#86663a"
  format-heic: "#5b4e8c"
  format-document: "#3a3d39"
typography:
  display:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  body:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Figtree, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
  mono-tab:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 700
    letterSpacing: "0.025em"
  mono-data:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    fontFeature: "tnum"
  mono-stamp:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.05em"
rounded:
  bar: "2px"
  stamp: "4px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ink-on}"
    rounded: "{rounded.md}"
    typography: "{typography.label}"
    padding: "0 24px"
    height: "40px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    typography: "{typography.label}"
    padding: "0 12px"
    height: "32px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
  format-tab:
    backgroundColor: "{colors.format-jpg}"
    textColor: "{colors.ink-on}"
    typography: "{typography.mono-tab}"
    rounded: "{rounded.md}"
    padding: "0 8px"
    height: "28px"
  format-select:
    backgroundColor: "{colors.format-png}"
    textColor: "{colors.ink-on}"
    typography: "{typography.mono-tab}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
    width: "88px"
  stamp:
    backgroundColor: "transparent"
    textColor: "{colors.stamp-green}"
    typography: "{typography.mono-stamp}"
    rounded: "{rounded.stamp}"
    padding: "4px 8px"
  folder-card:
    backgroundColor: "{colors.folder-stock}"
    rounded: "{rounded.xl}"
  drop-tray:
    backgroundColor: "{colors.folder-stock}"
    rounded: "{rounded.xl}"
    padding: "32px 24px"
---

# Design System: BrowserConvert

## Overview

**Creative North Star: "The Index Tabs"**

The page is a filing cabinet. A cool grey ground holds one folder of card stock, the file stack, and every file inside it is a folder wearing an index tab in its format's colour. Choosing an output format re-tabs the file; converting it stamps it DONE in green ink. Everything that is not a format code or a stamp is ink on paper: near-black text, one-pixel hairlines, no tinted panels, no gradients.

Density is office-stationery tight: rows of a ledger rather than cards of a dashboard. Numbers are set in a monospace face with tabular figures and signed deltas, and file sizes are drawn as bars whose length is true to the byte count on a scale shared by the whole list. The visitor's own thumbnails are the only photographic colour on the page.

The system has a light and a dark ground that follow `prefers-color-scheme`; the dark ground swaps paper for a warm-neutral charcoal and keeps the format tab colours unchanged.

**Key Characteristics:**
- Grey cabinet ground, folder-stock card, ink text, 1px hairlines.
- Colour is a code: nine image formats each own one tab colour; documents share one dark slate.
- Index tabs seated on a 1.5px ink edge, rounded on top only.
- Figtree for words, JetBrains Mono for every code, size and dimension.
- Exact-length size bars on a shared scale.
- A green outlined rubber stamp for "on your device" and "done", landing once.

## Colors

A colourless filing-cabinet palette in which colour is reserved for meaning: format codes and the stamp.

### Primary
- **Ink** (light `#1b1d1f`, dark `#eceee8`): text, primary buttons, focus rings, the folder edge under tabs, the converted-size bar. Primary actions are ink, never a hue.

### Secondary
- **Stamp Green** (light `#17794f`, dark `#4cc38a`): the outlined rubber stamp ("Converted on your device · nothing uploaded" in the top bar, DONE on a converted thumbnail) and the text-selection wash (30% mix). It means "on-device" and "done", nothing else.

### Tertiary: format codes
Each format owns one tab colour (white text unless noted; every pair holds 4.5:1 or better):
- **Brick** JPG (`#c23a22`), **Blueprint Blue** PNG (`#2563c9`), **Ledger Green** WEBP (`#167a51`), **Violet** AVIF (`#7449cf`), **Amber** GIF (`#e8a317`, ink text), **Rose** ICO (`#bf3a6e`), **Slate** TIFF (`#56667a`), **Teal** SVG (`#0b7a7a`), **Umber** BMP (`#86663a`), **Dusk Violet** HEIC (`#5b4e8c`, input only).
- **Document Slate** (`#3a3d39`): PDF, DOC, DOCX, PPTX and XLSX share one tab; they are sources of images, not formats to convert to.
- These are the same in light and dark.

### Neutral
- **Cabinet Grey** (light `#e4e6e1`, dark `#161816`): page ground.
- **Bar Grey** (light `#eef0eb`, dark `#1b1d1b`): top bar and the lower formats/facts band.
- **Folder Stock** (light `#f6f7f3`, dark `#1e201e`): the file-stack card and the drop tray.
- **Popover Stock** (light `#fbfcf9`, dark `#232622`): select menus.
- **Well Grey** (light `#eceee9`, dark `#262925`): settings well, checkerboard squares behind thumbnails.
- **Graphite** (light `#5e625a`, dark `#a3a89f`): secondary text, metadata, arrows.
- **Border Grey** (light `#c6c9c2`, dark `#343832`): default 1px borders (card, header, section rules).
- **Hairline** (light `#d7dad3`, dark `#2c2f2b`): row dividers inside lists.
- **Field Grey** (light `#9da197`, dark `#4a4f48`): input strokes, dashed tray and empty-tab outlines, scrollbar thumb.
- **Original Bar** (light `#7d8278`, dark `#80867c`): the original-size bar.
- **Error Red** (light `#b3261e`, dark `#f2786c`): error text and decode-failure icon only.

### Named Rules
**The Colour Is a Code Rule.** Hue appears only as a format tab or the stamp. A format colour never decorates anything else, and no new hue enters the page without a meaning.

**The Ink Acts Rule.** Primary actions, focus rings, and the "after" size bar are ink. If it is a button, it is ink, outlined ink, or bare.

**The Thumbnails Are the Only Photographs Rule.** No illustrations, stock imagery or colour fields; the visitor's files supply the only pictures.

## Typography

**Display Font:** Figtree (self-hosted variable woff2, weights 300 to 900, with ui-sans-serif, system-ui)
**Body Font:** Figtree
**Label/Mono Font:** JetBrains Mono (self-hosted variable woff2, weights 400 to 800, with ui-monospace)

**Character:** A friendly, geometric grotesque at heavy weights for headings against a workmanlike mono for anything that is a code or a measurement, like a typed label on a printed form.

### Hierarchy
- **Display** (800, 2rem mobile / 2.75rem from 640px, line-height 1.05, -0.025em, balanced): the single page headline.
- **Headline** (800, 1.5rem, tight tracking): lower-band section heads. The wordmark uses the same weight at 17px.
- **Title** (600 to 700, 15 to 16px): file names (600, 15px, truncated), stack header and empty-state heading (700, 16px).
- **Body** (400, 16px, 17px lede from 640px; graphite for secondary copy; measure capped near 38ch for ledes).
- **Label** (600, 14px): buttons and small group labels ("Converts to").
- **Mono tab** (JetBrains Mono 700, 12px, slight tracking, uppercase codes): format tabs.
- **Mono data** (JetBrains Mono 400, 11 to 13px, tabular figures): sizes, dimensions, totals, In/Out markers. The "after" size is set 700 in ink.
- **Mono stamp** (JetBrains Mono 700, 10 to 11px, wide tracking, uppercase): stamps only.

### Named Rules
**The Typed Label Rule.** Format codes, byte sizes, pixel dimensions, percentages and keyboard keys are always mono with tabular figures. Words are never mono.

**The Signed Delta Rule.** Size changes print with a true sign: `+557%`, `−89%` (U+2212 minus), `±0%`; reductions cap at −99%. Estimates are prefixed `≈` until the file is converted.

## Layout

A centred 1240px container with 20px side padding (32px from 640px). From 1024px the main area is two columns: a 400px left column (headline, lede, drop tray, "Converts to" tab legend, sticky at 32px from the top) and the file-stack card filling the rest, 48px apart. Below 1024px everything stacks; once files are present the headline hides on small screens so the tray and stack lead.

The top bar is 56px tall on Bar Grey with a bottom border: logo and wordmark left, stamp right. A lower band on Bar Grey repeats the 400px / 1fr grid for "Every format it reads" (a two-column ledger of tab, description, In/Out) and "Good to know" (a 13rem term column).

Rhythm is ledger-like: list rows are 16px vertical by 16 to 20px horizontal, separated by hairlines, the last row borderless. The stack card's header and footer are 14px vertical with a Border Grey rule. The stack footer (total, ZIP, Convert) is sticky to the bottom of the viewport. Touch targets grow to 40px on small screens (tabs, selects, row buttons).

## Elevation & Depth

Flat. Depth is told by ground colour (cabinet grey, folder stock, popover stock) and 1px borders, not shadows. The single shadow in use is the select menu's popover shadow inherited from the Radix select; everything at rest on the page has none.

### Named Rules
**The Paper Lies Flat Rule.** Surfaces never lift at rest or on hover. A layer reads as a separate sheet through its stock colour and its edge.

## Shapes

- **Index tab:** 8px radius on the top corners, square at the bottom, always seated on a 1.5px ink rule that stands for the folder edge. Paired tabs (detected format, arrow, output format) share one edge.
- **Folder and tray:** 14px radius. The drop tray is dashed (1.5px, Field Grey; ink while dragging).
- **Buttons, thumbnails, inputs:** 8px; the default-size button 10px.
- **Stamp:** 4px radius, 2px outline, rotated (-2deg in the top bar, -8deg on DONE).
- **Size bars:** 6px tall, 2px radius.
- **Step numerals:** full circle with a 1.5px ink outline.
- **Empty tab:** dashed Field Grey outline, graphite text, used for "Mixed" and unknown formats.

## Components

### Buttons
Ink stationery: solid ink, outlined ink, or bare.
- **Shape:** gently rounded (8px; default size 10px).
- **Primary:** ink fill, white text (dark mode: light ink fill, charcoal text), 600 weight. Sizes in use: 32px (sm), 40px (lg), 44px (stack footer Convert), 48px with 16px text (empty tray "Choose files"). Hover darkens to 90% ink.
- **Outline:** transparent with a 1.5px border at 85% ink; hover lays a 6% ink wash. Used for per-row Convert/Retry, Paste, ZIP.
- **Ghost:** bare; hover 7% ink wash. Used for Settings, Clear, row remove (graphite icon).
- **Secondary:** Cabinet Grey fill, used as the pressed state of the Settings toggle.
- **Focus:** 2px ink ring with a 2px offset in the ground colour.
- **Toggle chips:** ICO sizes reuse primary (on) and outline (off) buttons with `aria-pressed`.

### Format Tab (signature)
A mono code on a coloured index tab (28px tall, min 48px wide, 8px horizontal padding). Read-only tabs mark a file's detected format, the "Converts to" legend and the formats ledger. Set the tab with the format's colour pair; never restyle its colour.

### Format Select (signature)
The output format is the coloured tab itself: an 88px by 32px select trigger painted in the chosen format's colour pair with the tab shape, chevron in the tab's text colour. Hover brightens (110%); focus is the ink ring offset on folder stock. With no single value it shows the empty dashed tab ("Mixed"). The menu lists each format as a small tab beside its description in graphite.

### Size Bars
Two stacked 6px bars per file on one scale shared by the whole list (the largest original or result): Original Bar grey for the input, ink for the result, minimum length 8px so tiny files still read as a bar. The result bar animates width over 300ms. Below them, a mono line: original size, `→`, result size in 700 ink, signed delta; a second line gives pixel dimensions and any quality/resize notes.

### Stamp
A 2px Stamp Green outline, mono uppercase text, no fill (DONE sits on folder stock so it covers the thumbnail corner).
- **On-device stamp:** top bar right, -2deg, with a lock icon; short text on mobile.
- **DONE stamp:** overlaps the thumbnail's bottom-right corner. It lands once: 320ms, `cubic-bezier(0.16, 1, 0.3, 1)`, from 0 opacity, 1.7x scale and -18deg to full opacity, 1x and -8deg. Under `prefers-reduced-motion` it appears at rest without animation.

### File Stack (card)
Folder Stock, 1px Border Grey, 14px radius. Header: count, "Convert all to" select, Settings and Clear ghosts; below 640px the count and icon-only Settings and Clear share the first line and "Convert all to" takes its own line. Settings open into a Well Grey band. Rows: 56px checkerboard thumbnail (8px radius, border), name and sizes, the tab pair on its ink edge, a 128px action column (outline Convert, primary Download once done), remove. On mobile the tab pair and action wrap to a full-width second line.

### Drop Tray
Folder Stock, dashed 1.5px Field Grey outline, 14px radius. Empty: "Drop files here" (20px, 700), supported types in graphite, primary "Choose files" and outline "Paste" at 48px, a Ctrl + V hint with keycap `kbd`s. Compact once files exist: one line, "Add more files", sm Paste and Choose files. Dragging turns the outline ink and overlays "Drop to add".

### Inputs / Fields
Radix/shadcn inputs and selects: 1px Field Grey stroke, 8px radius, 36px tall, transparent fill. Labels 14px 500 with a graphite hint right-aligned.

### Navigation
None beyond the top bar; the page is a single task surface.

## Do's and Don'ts

### Do:
- **Do** give every image format its own tab colour from the format palette, and seat tabs on a 1.5px ink rule.
- **Do** make the output-format control the coloured tab itself, so changing a format visibly re-tabs the file.
- **Do** keep primary actions and focus rings ink.
- **Do** set sizes, dimensions, codes and deltas in JetBrains Mono with tabular figures and true minus signs.
- **Do** draw sizes as bars on one shared scale so lengths compare across files.
- **Do** keep stamp green for "on your device" and "done" only, and let the DONE stamp land once per file.
- **Do** separate list rows with hairlines and keep surfaces flat.

### Don't:
- **Don't** use a format colour for anything other than its format code.
- **Don't** introduce a brand accent hue for buttons, links or highlights; ink does that job.
- **Don't** add shadows to cards, rows or buttons at rest or on hover.
- **Don't** set words in mono or codes and numbers in Figtree.
- **Don't** replay the stamp animation or loop it; it lands once and stays still under reduced motion.
