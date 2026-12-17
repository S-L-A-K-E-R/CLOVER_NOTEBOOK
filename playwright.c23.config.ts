import { defineConfig } from "@playwright/test";
import base, { preview } from "./playwright.config";

export default defineConfig({
  ...base,
  grepInvert: undefined,
  grep: /@c23-preview/,
  webServer: preview("dist-c23"),
});
