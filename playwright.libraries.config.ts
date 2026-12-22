import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Every feature of every library, against the existing build in dist/.
export default defineConfig({
  ...base,
  grepInvert: undefined,
  grep: /@all-libraries/,
  timeout: 300000,
});
