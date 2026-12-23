import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Full checks of a whole area, such as every feature of every library. Each
// file in tests/checks/ is one check. They open the existing build in dist/.
export default defineConfig({
  ...base,
  testDir: "./tests/checks",
  testMatch: "*.check.ts",
  timeout: 300000,
});
