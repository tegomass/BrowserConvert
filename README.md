<div align="center">

# BrowserConvert

**Convert images and work with PDFs entirely in your browser.**<br>
Nothing is uploaded: every file is processed on your own device.

[![Live demo](https://img.shields.io/badge/live_demo-open_the_app-2ea44f?style=for-the-badge&logo=googlechrome&logoColor=white)](https://tegomass.github.io/BrowserConvert/)

[![Deploy](https://github.com/tegomass/BrowserConvert/actions/workflows/deploy.yml/badge.svg)](https://github.com/tegomass/BrowserConvert/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/github/license/tegomass/BrowserConvert)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/tegomass/BrowserConvert?style=flat)](https://github.com/tegomass/BrowserConvert/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/tegomass/BrowserConvert)](https://github.com/tegomass/BrowserConvert/commits/master)
![Privacy: no uploads](https://img.shields.io/badge/privacy-no_uploads-blueviolet)
<br>
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)

[![BrowserConvert demo: three images converted to WEBP and downloaded as a ZIP](docs/demo.gif)](https://tegomass.github.io/BrowserConvert/)

</div>

## Features

**Images**
- Convert between JPG, PNG, WEBP, AVIF, GIF, BMP, ICO, TIFF and SVG; read HEIC photos.
- Shows the estimated output size before you download, with an optional maximum file size.
- Extracts the images embedded in PDF, DOC/DOCX, PPTX and XLSX files.
- Drop a ZIP to convert a whole batch: its images and documents are unpacked into the list.
- Spots duplicates across everything you add: exact copies are skipped, and the same picture at another size or quality is marked so you can remove the extras in one click, keeping the largest.
- Drop files anywhere on the page; in the PDF tools, dropping a PDF replaces the open one.
- Download files one by one or all at once as a ZIP.

**PDF**
- Merge, split and reorder pages, keeping forms and bookmarks.
- Compress, stamp and fill forms.
- Edit the metadata, or delete it all: properties, XMP, EXIF in photos, app data and what earlier saves left behind.

## How it compares

| | BrowserConvert | iLovePDF | CloudConvert | Squoosh |
| --- | :---: | :---: | :---: | :---: |
| Files stay on your device | ✅ | ❌ uploaded | ❌ uploaded | ✅ |
| Free, no daily or file-size quota | ✅ | ❌ | ❌ | ✅ |
| No account, no ads | ✅ | ❌ | ❌ | ✅ |
| Image conversion | ✅ | ✅ | ✅ | ✅ |
| Many files at once, ZIP download | ✅ | ✅ | ✅ | ❌ |
| PDF merge, split, compress | ✅ | ✅ | ✅ | ❌ |
| Open source, self-hostable | ✅ | ❌ | ❌ | ✅ |

The only limit is your device's memory. For video, audio or CAD formats, CloudConvert covers far more; to fine-tune the compression of a single image, Squoosh gives more control.

## Quick start

Requires [Node.js](https://nodejs.org/) 26 or later (see `.nvmrc`).

```sh
git clone https://github.com/tegomass/BrowserConvert.git
cd BrowserConvert
npm install
npm run dev       # development server at http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve the production build locally
npm test          # test the PDF tools in three browsers (first: npx playwright install chromium firefox webkit)
```

## Rebrand your copy

The app name and texts come from environment variables, so you can publish your own copy without touching the code.

1. Create a `.env.local` file next to `.env` (it is git-ignored).
2. Override only the values you want to change:

   ```env
   VITE_APP_NAME=My Converter
   VITE_APP_TAGLINE=private file tools for our team
   VITE_APP_SOURCE_URL=
   ```

3. Rebuild with `npm run build`.

| Variable | Used for | Default |
| --- | --- | --- |
| `VITE_APP_NAME` | Header, browser tab title, footer | `BrowserConvert` |
| `VITE_APP_TITLE` | Browser tab title and link-preview title (empty uses the name) | A keyword-rich title |
| `VITE_APP_TAGLINE` | Footer text after the name (empty hides it) | `conversion runs entirely in your browser` |
| `VITE_APP_DESCRIPTION` | `<meta name="description">` for search engines and link previews | A short description of the app |
| `VITE_APP_URL` | Public address of the site, for the link-preview image and canonical URL (empty skips them) | The GitHub Pages demo |
| `VITE_APP_SOURCE_URL` | "Source" link in the footer (empty hides it) | This repository |

The values are written into the build, so changing one means rebuilding. They are also visible to anyone who opens the site: never put secrets in them.

On GitHub Pages, set the same names as repository **variables** (Settings → Secrets and variables → Actions → Variables) instead of using `.env.local`; the deploy workflow passes them to the build.

## Deploy

`npm run build` produces a static site in `dist/` that works on any web host, at the root of a domain or in a subfolder. No server-side code is needed.

### GitHub Pages

The included workflow (`.github/workflows/deploy.yml`) builds and publishes the site on every push to `master`. In a fork:

1. Go to **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `master`, or run the workflow by hand from the **Actions** tab.

Your copy is then served at `https://<your-user>.github.io/<repo-name>/`.

## Built with

React, Vite, Tailwind CSS and shadcn/ui. File handling uses [pdf.js](https://github.com/mozilla/pdf.js), [pdf-lib](https://github.com/Hopding/pdf-lib), [heic2any](https://github.com/alexcorvi/heic2any), [UTIF](https://github.com/photopea/UTIF.js), [gifenc](https://github.com/mattdesl/gifenc), [ImageTracer](https://github.com/jankovicsandras/imagetracerjs), [JSZip](https://github.com/Stuk/jszip) and [cfb](https://github.com/SheetJS/js-cfb).

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
