# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Public visitors arriving from search with a one-off job ("heic to jpg", "png to ico", "get images out of this PDF"). They don't know the tool, won't read instructions, and often arrive on a phone. Success for them is: file in, right format out, downloaded, in under a minute.

## Product Purpose
A free image converter that runs entirely in the browser. Converts between common image formats and extracts embedded images from PDF and Office documents. Success means a first-time visitor completes a conversion without hesitation, on desktop or mobile.

## Positioning
Nothing is uploaded: decoding, conversion and extraction run locally on the visitor's device. It also reads each file's real signature, so a mislabeled file converts correctly.

## Operating Context
- Entry is a single page, usually from a search result. Files come from drag and drop, the file picker, or the clipboard (Ctrl+V anywhere, or a Paste button).
- Typical batch is 1 to a few files; documents can expand into many extracted images.
- Live output-size estimates are computed in the background per file.

## Capabilities and Constraints
- Inputs: JPG, PNG, WEBP, AVIF, GIF, BMP, ICO, TIFF, SVG, HEIC, PDF, DOC, DOCX, PPTX, XLSX.
- Outputs: JPG, PNG, WEBP, GIF, BMP, ICO, TIFF, SVG, plus AVIF when the browser can encode it.
- Per-file output format, or "convert all to"; settings shown only when relevant to the chosen targets: max file size, quality, resize, background colour, SVG trace/embed and colour count, ICO sizes.
- Per-file download, and ZIP download for multiple results.
- React + Vite + Tailwind v4 + shadcn/ui (Radix). Client-side only; no server.

## Brand Commitments
- The privacy promise ("Files never leave your device") stays prominent. It is the product's main differentiator.
- Name: "BrowserConvert" (confirmed by the user on 2026-12-14; replaces "Image Convertor").

## Evidence on Hand
No testimonials, usage numbers, or benchmarks exist. Do not invent any.

## Product Principles
1. The task is the page: adding a file is possible within the first viewport, on any screen.
2. One obvious next step at every stage: add → choose format → convert → download.
3. Advanced options exist but stay out of the way until a visitor asks for them.
4. Privacy is shown, not just claimed: say plainly that work happens on the device.
5. Mobile is a first-class context, not a squeezed desktop.
