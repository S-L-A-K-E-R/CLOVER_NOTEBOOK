import { test, expect } from "@playwright/test";
import { catalog, includeLine } from "../src/catalog.ts";
test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await page.getByLabel("Libraries", { exact: true }).click();
});
test("filter libraries, insert a header once and explain unavailable entries", async ({
  page,
}) => {
  const search = page.getByLabel("Search libraries");
  await expect(page.locator(".catalog-name")).toHaveCount(38);
  await search.fill("malloc");
  await page.getByText("stdlib.h", { exact: true }).click();
  await page.getByRole("button", { name: "Add include" }).click();
  await expect(page.locator(".cm-content").first()).toContainText(
    "#include <stdlib.h>",
  );
  await expect(
    page.getByRole("button", { name: "Included", exact: true }),
  ).toBeDisabled();
  await search.fill("<signal.h>");
  await page.getByText("signal.h", { exact: true }).click();
  await expect(page.locator(".catalog-detail")).toContainText(
    "signal emulation",
  );
  await expect(page.getByRole("button", { name: "Add include" })).toHaveCount(
    0,
  );
  await search.fill("no-such-header");
  await page.getByRole("button", { name: "Clear search" }).click();
  await page.getByRole("button", { name: /^Standard C/ }).click();
  await expect(page.locator(".catalog-name")).toHaveCount(7);
});
test("the enabled standard C includes compile together under Clover's default C17", async ({
  page,
}) => {
  const source =
    catalog
      .filter((e) => e.edition && !e.blocked)
      .map((e) => includeLine(e.header))
      .join("\n") + '\nint main(void){puts("headers ok");}';
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: "headers.c",
      mimeType: "text/plain",
      buffer: Buffer.from(source),
    });
  await expect(page.locator(".tab.current")).toContainText("headers.c");
  await page.keyboard.press("F5");
  await expect(page.locator(".console")).toContainText("headers ok");
});
test("stb_ds and streaming statistics examples run and SDL presents a real frame", async ({
  page,
}) => {
  for (const [name, output] of [
    ["stb_ds", "Count: 10, last: 81"],
    ["Clover Stats", "Mean 5.00, SD 2.00"],
    ["SDL3 Canvas", ""],
  ]) {
    await page.getByText(name, { exact: true }).click();
    await page.getByRole("button", { name: "Open example" }).click();
    await page.keyboard.press("F5");
    if (output) {
      await expect(page.locator(".console")).toContainText(output);
      await expect(page.locator(".run")).not.toHaveClass(/stop/);
    }
  }
  const canvas = page.locator(".game canvas");
  await expect(canvas).toBeVisible();
  expect(
    await canvas.evaluate((el: HTMLCanvasElement) =>
      Array.from(el.getContext("2d")!.getImageData(1, 1, 1, 1).data),
    ),
  ).toEqual([18, 24, 35, 255]);
  await canvas.press("Escape", { delay: 180 });
  await expect(page.locator(".run")).not.toHaveClass(/stop/);
});
