import { defineConfig } from "@playwright/test";
const base = "/CLOVER_NOTEBOOK/";
const baseURL = "http://127.0.0.1:4173" + base;
export function preview(outDir = "dist") {
  return {
    command: `npm run preview -- --outDir ${outDir} --base ${base} --port 4173 --host 127.0.0.1 --strictPort`,
    url: baseURL,
  };
}

export default defineConfig({
  grepInvert: /@c23-preview|@all-libraries/,
  testDir: "./tests",
  testMatch: "*.spec.ts",
  timeout: 60000,
  workers: 1,
  expect: { timeout: 25000 },
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ["--disable-gpu"] }
      : {},
  },
  webServer: preview(),
});
