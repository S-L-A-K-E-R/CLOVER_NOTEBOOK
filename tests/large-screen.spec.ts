import { test, expect, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const width = async (page: Page, selector: string) =>
  (await page.locator(selector).first().boundingBox())!.width;
const fontSize = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
const openNotebook = (page: Page) =>
  page.locator(".tab button").filter({ hasText: ".ccnb" }).first().click();

test("a large window gets larger text and a wider notebook", async ({
  page,
}) => {
  await openExamples(page);
  await openNotebook(page);
  // Up to 1600px wide, sizes are exactly the ones written in the stylesheets.
  expect(await fontSize(page, ".cm-content")).toBe(14);
  expect(await fontSize(page, ".menubar")).toBe(13);

  await page.setViewportSize({ width: 2560, height: 1240 });
  expect(await fontSize(page, ".cm-content")).toBeCloseTo(17.5, 1);
  expect(await fontSize(page, ".menubar")).toBeCloseTo(16.25, 1);
  const area = await width(page, ".notebook-scroll");
  expect(await width(page, ".sheet")).toBeGreaterThan(area * 0.8);

  // A short, wide window keeps its lines of code.
  await page.setViewportSize({ width: 2560, height: 800 });
  expect(await fontSize(page, ".cm-content")).toBe(14);
});

test("resizing panels follows the pointer on a large window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 2560, height: 1240 });
  await openExamples(page);
  async function drag(selector: string, dx: number, dy: number) {
    const box = (await page.locator(selector).boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
  }
  const sidebar = await width(page, ".sidebar");
  await drag(".side-size", 100, 0);
  expect(
    Math.abs((await width(page, ".sidebar")) - sidebar - 100),
  ).toBeLessThan(3);
  await drag(".rail-size", 230, 0);
  // The bar eases to its final width after the drag.
  await expect(page.locator(".rail-body")).not.toHaveAttribute("data-easing");
  const rail = await width(page, ".rail");
  // The bar ends after its longest title, 1.25 times larger here.
  expect(rail).toBeGreaterThan(180);
  expect(rail).toBeLessThanOrEqual(165 * 1.25);
  await page.reload();
  expect(await width(page, ".rail")).toBeCloseTo(rail, 0);
  // The bar shrinks with a smaller window.
  await page.setViewportSize({ width: 1440, height: 900 });
  // Letters do not scale exactly, and the bar is as wide as its longest title.
  expect(Math.abs((await width(page, ".rail")) - rail / 1.25)).toBeLessThan(2);
});

test("menus stay inside a large window", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1240 });
  await openExamples(page);
  const editor = (await page.locator(".cm-content").first().boundingBox())!;
  await page
    .locator(".cm-content")
    .first()
    .click({
      button: "right",
      position: { x: Math.min(editor.width - 5, 2200), y: 10 },
    });
  const menu = (await page.getByRole("menu").boundingBox())!;
  expect(menu.x + menu.width).toBeLessThanOrEqual(2560);
});
