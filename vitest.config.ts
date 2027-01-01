import path from "node:path"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

// The PDF tools need a real browser (canvas, XML, image decoding), and browsers differ in exactly those parts,
// so every test runs in the engines of Chrome, Firefox and Safari.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  optimizeDeps: { include: ["pdf-lib", "pdfjs-dist/legacy/build/pdf.mjs"] },
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      screenshotFailures: false,
      instances: [{ browser: "chromium" }, { browser: "firefox" }, { browser: "webkit" }],
    },
  },
})
