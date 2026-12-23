import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4173/";
export function preview(outDir = "dist") {
  return {
    // Vite's lock outlives a run for a moment, which stops a run that follows
    // directly, as in CI. --strictPort still refuses two servers at once.
    command: `npm run preview -- --outDir ${outDir} --base / --port 4173 --host 127.0.0.1 --strictPort --bypass-lock`,
    url: baseURL,
  };
}

export default defineConfig({
  grepInvert: /@c23-preview/,
  testDir: "./tests",
  testMatch: "*.spec.ts",
  timeout: 60000,
  workers: 1,
  expect: { timeout: 25000 },
  use: {
    baseURL,
    // Clover starts in Gray on a dark computer and in Light on a light one.
    colorScheme: "dark",
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ["--disable-gpu"] }
      : {},
  },
  webServer: preview(),
});
