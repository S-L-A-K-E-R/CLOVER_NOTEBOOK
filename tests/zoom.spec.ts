import { expect, test, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const openView = (page: Page) =>
  page.getByRole("button", { name: "View", exact: true }).click();
const value = (page: Page) =>
  page.getByRole("menuitem", { name: /^Reset zoom/ });
const box = async (page: Page, selector: string) =>
  (await page.locator(selector).first().boundingBox())!;

test("the View menu zooms the whole interface and stays under the pointer", async ({
  page,
}) => {
  await openExamples(page);
  const text = page.locator(".cm-content").first();
  await expect(text).toHaveCSS("font-size", "14px");
  const bar = (await box(page, ".top")).height;
  await openView(page);
  await expect(value(page)).toHaveText("100%");
  const plus = page.getByRole("menuitem", { name: "Zoom in" });
  // The menu moves a few pixels while it opens.
  await page.waitForFunction(
    () => !document.querySelector(".app-menu")!.getAnimations().length,
  );
  const start = (await plus.boundingBox())!;
  const x = start.x + start.width / 2,
    y = start.y + start.height / 2;
  // Click the same spot, as a person would.
  for (const next of ["110%", "125%", "150%"]) {
    await page.mouse.click(x, y);
    await expect(value(page)).toHaveText(next);
  }
  const end = (await plus.boundingBox())!;
  expect(Math.abs(end.x - start.x)).toBeLessThan(2);
  expect(Math.abs(end.y - start.y)).toBeLessThan(2);
  await expect(text).toHaveCSS("font-size", "21px");
  expect((await box(page, ".top")).height).toBeCloseTo(bar * 1.5, 0);
  await page.keyboard.press("Escape");

  await expect(page.locator(".saved")).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(text).toHaveCSS("font-size", "21px");
  await openView(page);
  await value(page).click();
  await expect(value(page)).toHaveText("100%");
  await expect(text).toHaveCSS("font-size", "14px");
});

test("zoom shortcuts work in the editor and stop at the limits", async ({
  page,
}) => {
  await openExamples(page);
  const text = page.locator(".cm-content").first();
  await text.click();
  const source = await text.textContent();
  await page.keyboard.press("Alt+Shift+Equal");
  await expect(page.locator(".toast")).toContainText("Zoom 110%");
  for (let i = 0; i < 8; i++) await page.keyboard.press("Alt+Shift+Equal");
  await expect(page.locator(".toast")).toContainText("Zoom 200%");
  for (let i = 0; i < 12; i++) await page.keyboard.press("Alt+Shift+Minus");
  await expect(page.locator(".toast")).toContainText("Zoom 70%");
  await openView(page);
  await expect(page.getByRole("menuitem", { name: "Zoom out" })).toBeDisabled();
  await page.keyboard.press("Alt+Shift+Digit0");
  await expect(value(page)).toHaveText("100%");
  expect(await text.textContent()).toBe(source);
});

test("the caret stays on its line after zooming a file", async ({ page }) => {
  await openExamples(page);
  await page
    .locator(".tab")
    .filter({ hasText: "main.c" })
    .locator("button")
    .first()
    .click();
  const line = page.locator(".cm-line").filter({ hasText: "printf" });
  await line.click();
  await page.keyboard.press("End");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Alt+Shift+Equal");
  await expect(page.locator(".cm-content")).toHaveCSS("font-size", "21px");
  await expect(async () => {
    const row = (await line.boundingBox())!;
    const caret = await box(page, ".cm-cursor-primary");
    const middle = caret.y + caret.height / 2;
    expect(Math.abs(middle - row.y - row.height / 2)).toBeLessThan(3);
    expect(caret.height).toBeGreaterThan(20);
  }).toPass({ timeout: 5000 });
});

test("a large zoom uses the small-window layout and can be undone from the palette", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openExamples(page);
  await expect(page.locator(".sidebar")).toBeVisible();
  for (let i = 0; i < 5; i++) await page.keyboard.press("Alt+Shift+Equal");
  await expect(page.locator(".toast")).toContainText("Zoom 200%");
  // 1280px at 200% has the room of a 640px window.
  await expect(page.locator(".sidebar")).toHaveCount(0);
  await expect(page.locator(".menubar")).toBeHidden();
  const run = await box(page, ".run");
  expect(run.x + run.width).toBeLessThanOrEqual(1280);
  await page.getByLabel("Command palette", { exact: true }).click();
  await page.getByPlaceholder("Type a filename or command…").fill("Reset zoom");
  await page.keyboard.press("Enter");
  await expect(page.locator(".menubar")).toBeVisible();
});
