// Branding, read from .env / .env.local at build time. See README "Rebrand your copy".
const env = import.meta.env

export const appConfig = {
  name: env.VITE_APP_NAME || "BrowserConvert",
  tagline: env.VITE_APP_TAGLINE ?? "",
  sourceUrl: env.VITE_APP_SOURCE_URL ?? "",
} as const
