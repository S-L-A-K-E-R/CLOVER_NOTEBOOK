import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  grepInvert: undefined,
  grep: /@c23-preview/,
  webServer: {
    command:
      "npm run preview -- --outDir dist-c23 --base /CLOVER/ --port 4173 --host 127.0.0.1 --strictPort",
    url: "http://127.0.0.1:4173/CLOVER/",
  },
});
