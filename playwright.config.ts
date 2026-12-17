import { defineConfig } from "@playwright/test";
export default defineConfig({
  grepInvert: /@c23-preview/,
  testDir: "./tests",
  testMatch: "*.spec.ts",
  timeout: 60000,
  workers: 1,
  expect: { timeout: 25000 },
  use: {
    baseURL: "http://127.0.0.1:4173/CLOVER/",
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ["--disable-gpu"] }
      : {},
  },
  webServer: {
    command:
      "npm run preview -- --base /CLOVER/ --port 4173 --host 127.0.0.1 --strictPort",
    url: "http://127.0.0.1:4173/CLOVER/",
  },
});
