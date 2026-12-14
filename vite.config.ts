import path from "node:path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Relative asset paths: the build works at a domain root or in a subfolder (e.g. GitHub Pages).
  base: "./",
  // heic2any (~1.3 MB) is lazy-loaded only when a HEIC file is added.
  build: { chunkSizeWarningLimit: 1500 },
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
})
