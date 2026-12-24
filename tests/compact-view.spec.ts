import { expect, test, type Page } from "@playwright/test";
import { openExamples } from "./examples";

async function toggle(page: Page, name: string, wasOn: boolean) {
  await page.getByRole("button", { name: "View", exact: true }).click();
  const control = page.getByRole("menuitemcheckbox", { name });
  await expect(control).toHaveAttribute("aria-checked", String(wasOn));
  await control.click();
  await expect(control).toHaveAttribute("aria-checked", String(!wasOn));
  await page.keyboard.press("Escape");
}

test("compact view changes controls without losing the editor or rail preference", async ({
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
  await page.keyboard.insertText("// unsaved edit");
  const font = await code.evaluate((el) => getComputedStyle(el).fontSize);
  const icon = page.locator(".rail svg").first();
  const normal = (await icon.boundingBox())!.width;
  const height = (await page.locator(".top").boundingBox())!.height;
  await toggle(page, "Compact view", false);
  await expect
    .poll(async () => (await icon.boundingBox())!.width)
    .toBeLessThan(normal);
  expect((await page.locator(".top").boundingBox())!.height).toBeLessThan(
    height,
  );
  await expect(code).toHaveCSS("font-size", font);
  await toggle(page, "Hide icons", false);
  await expect(page.locator("svg.lucide:visible")).toHaveCount(0);
  const rail = page.locator(".rail");
  await expect(rail.getByLabel("Explorer", { exact: true })).toHaveText(
    "Files",
  );
  await rail.getByRole("separator").dblclick();
  await expect(rail.getByLabel("Explorer", { exact: true })).toHaveText(
    "Explorer",
  );
  await toggle(page, "Compact view", true);
  await expect.poll(async () => (await icon.boundingBox())!.width).toBe(normal);
  await expect(rail.getByLabel("Explorer", { exact: true })).toHaveText(
    "Explorer",
  );
  await expect(code).toContainText("// unsaved edit");
  await code.click();
  await page.keyboard.press("Control+z");
  await expect(code).not.toContainText("// unsaved edit");
});

test("text controls survive reload and remain usable on a narrow screen", async ({
  page,
}) => {
  await openExamples(page);
  await toggle(page, "Hide icons", false);
  await expect(page.locator(".saved")).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(page.locator(".rail").getByLabel("Libraries")).toHaveText(
    "Libs",
  );
  await page.setViewportSize({ width: 320, height: 760 });
  await page.getByLabel("Libraries", { exact: true }).click();
  const rail = (await page.locator(".rail").boundingBox())!;
  const place = async () => (await page.locator(".sidebar").boundingBox())!;
  await expect.poll(async () => (await place()).x).toEqual(rail.width);
  const sidebar = await place();
  expect(sidebar.x + sidebar.width).toBeLessThanOrEqual(320);
  const standard = page.getByRole("button", { name: /^Standard C/ });
  await expect(standard).toContainText("Show");
  await standard.click();
  await expect(standard).toContainText("Hide");
  const included = page.locator(".catalog-name[data-included]").first();
  await expect(included).toContainText("Included");
  await expect(included).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.getByLabel("Close sidebar").click();
  await expect(page.getByLabel("Clear outputs", { exact: true })).toHaveText(
    "Clear",
  );
  await page.locator("footer .term-trigger").click();
  await expect(
    page.locator(".term-tools").getByLabel("Terminal position"),
  ).toHaveText("Dock");
  await page.getByLabel("Close panel").click();
  await page.getByLabel("Command palette", { exact: true }).click();
  await page.getByPlaceholder("Type a filename or command…").fill("Hide icons");
  await page.keyboard.press("Enter");
  await expect(page.locator(".rail svg").first()).toBeVisible();
  await expect(page.locator(".app")).toHaveAttribute("data-density", "compact");
});
