import path from "node:path"
import { defineConfig, loadEnv, type Plugin } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

// Writes the <title> and the search-engine / link-preview tags from the branding variables.
// Link previews need an absolute image URL, so the og:url and og:image tags are only written
// when VITE_APP_URL is set.
function brandingMeta(env: Record<string, string>): Plugin {
  const name = env.VITE_APP_NAME || "BrowserConvert"
  const title = env.VITE_APP_TITLE || name
  const description = env.VITE_APP_DESCRIPTION || ""
  const url = env.VITE_APP_URL ? env.VITE_APP_URL.replace(/\/?$/, "/") : ""

  const meta = (attr: "name" | "property", key: string, value: string) =>
    `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`

  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    meta("name", "description", description),
    meta("property", "og:type", "website"),
    meta("property", "og:site_name", name),
    meta("property", "og:title", title),
    meta("property", "og:description", description),
    meta("name", "twitter:card", url ? "summary_large_image" : "summary"),
    meta("name", "twitter:title", title),
    meta("name", "twitter:description", description),
  ]
  if (url) {
    tags.push(
      `<link rel="canonical" href="${escapeHtml(url)}" />`,
      meta("property", "og:url", url),
      meta("property", "og:image", `${url}og-image.png`),
      meta("property", "og:image:width", "1200"),
      meta("property", "og:image:height", "630"),
      meta("property", "og:image:alt", `${name} screenshot`),
      meta("name", "twitter:image", `${url}og-image.png`),
    )
  }

  return {
    name: "branding-meta",
    transformIndexHtml: (html) =>
      html.replace("<!-- branding-meta -->", tags.join("\n    ")),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_APP_")
  return {
    plugins: [react(), tailwindcss(), brandingMeta(env)],
    // Relative asset paths: the build works at a domain root or in a subfolder (e.g. GitHub Pages).
    base: "./",
    // heic2any (~1.3 MB) is lazy-loaded only when a HEIC file is added.
    build: { chunkSizeWarningLimit: 1500 },
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "./src") },
    },
  }
})
