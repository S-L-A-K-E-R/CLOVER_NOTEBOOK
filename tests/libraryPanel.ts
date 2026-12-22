import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";

export async function openLibraries(page: Page) {
  await page.goto("./");
  await page.getByLabel("Libraries", { exact: true }).click();
}
export async function saveReport(page: Page) {
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save report" }).click();
  return readFileSync(await (await saved).path(), "utf8");
}
