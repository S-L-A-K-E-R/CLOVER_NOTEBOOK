import { test, expect, type Page } from "@playwright/test";
import { openExamples } from "./examples";

async function enter(page: Page) {
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("menuitem", { name: "Focus view" }).click();
  await expect(
    page
      .locator(".top, .sidebar, .rail, footer, .tabline, .terminal")
      .filter({ visible: true }),
  ).toHaveCount(0);
}
test("focus view gives the notebook full width and restores plots and panels", async ({
  page,
}) => {
  await openExamples(page);
  await expect(page.locator(".plot canvas")).toBeVisible();
  await page.keyboard.press("Control+Backquote");
  await expect(page.locator(".terminal")).toBeVisible();
  await enter(page);
  await expect(
    page
      .locator(".nb-bar, .output, .cell.md, .cell-tools, .add-end")
      .filter({ visible: true }),
  ).toHaveCount(0);
  const code = page.locator(".cm-content").first();
  await expect(code).toBeFocused();
  expect((await code.boundingBox())!.width).toBeGreaterThan(1250);
  await page.keyboard.press("Escape");
  await expect(page.locator(".terminal")).toBeVisible();
  await expect(page.locator(".plot canvas")).toBeVisible();
  await expect(page.locator(".sidebar")).toBeVisible();
});
test("focus view preserves C editor undo, exits by button and reveals runs", async ({
  page,
}) => {
  await openExamples(page);
  await page
    .locator(".tab")
    .filter({ hasText: "main.c" })
    .locator("button")
    .first()
    .click();
  const code = page.locator(".cm-content");
  await code.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("// working");
  await enter(page);
  await expect(code).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(code).not.toContainText("// working");
  await page.getByRole("button", { name: "Exit focus view (Esc)" }).click();
  await expect(page.locator(".top")).toBeVisible();
  await enter(page);
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("Hello, Clover!");
  await expect(page.locator(".top")).toBeVisible();
});
