import { expect, type Page } from "@playwright/test";

// A new browser has example files in the Explorer and nothing open. This opens
// signals.ccnb and main.c, for tests that need a notebook or a program.
export async function openExamples(page: Page, address = "./") {
  await page.goto(address);
  // The notebook comes last too, so that it is the file on screen.
  for (const name of ["signals.ccnb", "main.c", "signals.ccnb"]) {
    await page.locator(".file-name", { hasText: name }).click();
    await expect(page.locator(".tab.current")).toContainText(name);
  }
}
