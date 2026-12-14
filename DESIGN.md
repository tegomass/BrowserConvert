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

<!-- impeccable:design-map -->
Name: BrowserConvert
Colors: primary: ink #1b1d1f; secondary: stamp-green #17794f; tertiary: format-jpg #c23a22; neutral: cabinet-grey #e4e6e1; error: error-red #b3261e; secondary: dark-stamp-green #4cc38a (+17 more in the sidecar)
Fonts: Figtree (display, headline, title, body, label); JetBrains Mono (mono-tab, mono-data, mono-stamp)
Type sizes: display 2.75rem, headline 1.5rem, title 15px, body 1rem, label 0.875rem, mono-tab 0.75rem, mono-data 0.75rem, mono-stamp 11px
Spacing: xs 4px, sm 8px, md 16px, lg 24px, xl 48px
Radius: bar 2px, stamp 4px, md 8px, lg 10px, xl 14px, full 9999px
North Star: "The Index Tabs"
Rules:
- The Colour Is a Code Rule. Hue appears only as a format tab or the stamp.
- The Ink Acts Rule. Primary actions, focus rings, and the "after" size bar are ink.
- The Thumbnails Are the Only Photographs Rule. No illustrations, stock imagery or colour fields; the visitor's files supply the only pictures.
- The Typed Label Rule. Format codes, byte sizes, pixel dimensions, percentages and keyboard keys are always mono with tabular figures.
- The Signed Delta Rule. Size changes print with a true sign: `+557%`, `−89%` (U+2212 minus), `±0%`; reductions cap at −99%.
- The Paper Lies Flat Rule. Surfaces never lift at rest or on hover.
Don't:
- Don't use a format colour for anything other than its format code.
- Don't introduce a brand accent hue for buttons, links or highlights; ink does that job.
- Don't add shadows to cards, rows or buttons at rest or on hover.
- Don't set words in mono or codes and numbers in Figtree.
- Don't replay the stamp animation or loop it; it lands once and stays still under reduced motion.
Do:
- Do give every image format its own tab colour from the format palette, and seat tabs on a 1.5px ink rule.
- Do make the output-format control the coloured tab itself, so changing a format visibly re-tabs the file.
- Do keep primary actions and focus rings ink.
- Do set sizes, dimensions, codes and deltas in JetBrains Mono with tabular figures and true minus signs.
- Do draw sizes as bars on one shared scale so lengths compare across files.
- Do keep stamp green for "on your device" and "done" only, and let the DONE stamp land once per file.
- Do separate list rows with hairlines and keep surfaces flat.
Components (14): Buttons, Format Tab (signature), Format Select (signature), Size Bars, Stamp, File Stack (card), Drop Tray, Navigation, Primary Button, Outline Button, Ghost Button, Format Tab, Format Select, File Stack
Full: .impeccable/design-full.md (read a section when you need its detail)
