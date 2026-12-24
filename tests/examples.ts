import { expect, type Page } from "@playwright/test";

// A new browser has example files in the Explorer and nothing open. This opens
// signals.ccnb and main.c, for tests that need a notebook or a program.
export async function openExamples(page: Page, address = "./") {
  await page.goto(address);
  // The notebook comes last too, so that it is the file on screen.
  for (const name of ["signals.ccnb", "main.c", "signals.ccnb"]) {
    const file = page.locator(".file-name", { hasText: name });
    // On a phone, the Explorer opens over the page and closes with each file.
    if ((page.viewportSize()?.width ?? 1440) < 800)
      await page.getByLabel("Explorer", { exact: true }).click();
    await file.click();
    await expect(page.locator(".tab.current")).toContainText(name);
  }
}

/** Closes the window that the first new program or notebook opens. */
export const skipSetup = (page: Page) =>
  page.getByRole("button", { name: "Skip", exact: true }).click();
