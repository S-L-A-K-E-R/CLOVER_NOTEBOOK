import { test, expect } from "@playwright/test";
import { catalog, includeLine } from "../src/catalog.ts";
import { openExamples } from "./examples";
test.beforeEach(async ({ page }) => {
  await openExamples(page);
  await page.getByLabel("Libraries", { exact: true }).click();
});
test("categories start collapsed and search preserves manual choices", async ({
  page,
}) => {
  const categories = page.locator(".catalog-group");
  await expect(categories).toHaveText([
    /^Your libraries/,
    /^Standard C/,
    /^Data & formats/,
    /^Data science/,
    /^Mathematics/,
    /^Visuals & games/,
    /^Sound & music/,
    /^Testing/,
  ]);
  await expect(
    page.locator('.catalog-group[aria-expanded="false"]'),
  ).toHaveCount(8);
  await expect(page.locator(".catalog-name")).toHaveCount(0);
  await categories.nth(1).click();
  await categories.last().click();
  await categories.last().click();
  const search = page.getByLabel("Search libraries");
  await search.fill("SDL3");
  await expect(page.getByText("SDL3 Canvas", { exact: true })).toBeVisible();
  await search.clear();
  await expect(page.locator('.catalog-group[aria-expanded="true"]')).toHaveText(
    [/^Standard C/],
  );
});
test("included headers keep a tinted row until the include is removed", async ({
  page,
}) => {
  await page.getByRole("button", { name: /^Standard C/ }).click();
  const row = page.locator(".catalog-name").filter({ hasText: "assert.h" });
  await row.click();
  await page.getByRole("button", { name: "Add include" }).click();
  await expect(row.getByLabel("Included")).toBeVisible();
  await row.click();
  await page.mouse.move(0, 0);
  await expect(row).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const editor = page.locator(".cm-content").first();
  await editor.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("int main(void) {}");
  await expect(row.getByLabel("Included")).toHaveCount(0);
  await expect(row).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});
test("a selected library stays in line with the others", async ({ page }) => {
  await page.getByRole("button", { name: /^Standard C/ }).click();
  const name = page.getByText("errno.h", { exact: true });
  const left = async (part: typeof name) => (await part.boundingBox())!.x;
  const before = await left(name);
  await name.click();
  const include = page.getByText("#include <errno.h>", { exact: true });
  await expect(include).toBeVisible();
  expect(await left(name)).toBeCloseTo(before, 0);
  expect(await left(include)).toBeCloseTo(before, 0);
});
test("filter libraries, insert a header once and explain unavailable entries", async ({
  page,
}) => {
  const search = page.getByLabel("Search libraries");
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
  await expect(page.locator(".catalog-name")).toHaveCount(0);
});
test("the enabled standard C includes compile together under Clover's default C17", async ({
  page,
}) => {
  const source =
    catalog
      .filter((e) => e.edition && !e.blocked)
      .map((e) => includeLine(e.header))
      .join("\n") + '\nint main(void){puts("headers ok");}';
  await page.locator('input[type="file"]').setInputFiles({
    name: "headers.c",
    mimeType: "text/plain",
    buffer: Buffer.from(source),
  });
  await expect(page.locator(".tab.current")).toContainText("headers.c");
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("headers ok");
});
test("stb_ds and streaming statistics examples run and SDL presents a real frame", async ({
  page,
}) => {
  for (const [group, name, output] of [
    ["Data & formats", "stb_ds", "Count: 10, last: 81"],
    ["Data science", "Clover Stats", "Mean 5.00, SD 2.00"],
    ["Visuals & games", "SDL3 Canvas", ""],
  ]) {
    await page.getByRole("button", { name: group }).click();
    await page.getByText(name, { exact: true }).click();
    await page.getByRole("button", { name: "Open example" }).click();
    await page.keyboard.press("F8");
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
test("libraries link to their documentation, also when unavailable", async ({
  page,
}) => {
  const search = page.getByLabel("Search libraries");
  const link = (name: string) => page.getByRole("link", { name });
  for (const [header, entry, label, address] of [
    ["plot.h", "Clover Plot", "All functions", /\/plot\/README\.md#all-f/],
    ["raylib.h", "Raylib 2D", "Supported functions", /clover\/raylib\.md$/],
    ["signal.h", "signal.h", "All functions", /cppreference.*\/signal$/],
  ] as const) {
    await search.fill(header);
    await page
      .locator(".catalog-name")
      .filter({ has: page.getByText(entry, { exact: true }) })
      .click();
    await expect(link(label)).toHaveAttribute("href", address);
    await expect(link(label)).toHaveAttribute("target", "_blank");
    // Only what is made for Clover Notebook says how to use it elsewhere.
    await expect(link("Use it in other programs")).toHaveCount(
      header === "plot.h" ? 1 : 0,
    );
  }
});
test("the libraries follow the language of the open file", async ({ page }) => {
  await page.locator('input[type="file"]').setInputFiles({
    name: "tool.cpp",
    mimeType: "text/plain",
    buffer: Buffer.from("int main() {}\n"),
  });
  await expect(page.locator(".tab.current")).toContainText("tool.cpp");
  const language = (name: string) =>
    page
      .getByRole("group", { name: "Language of the examples and checks" })
      .getByRole("button", { name, exact: true });
  await expect(language("C++")).toHaveAttribute("aria-pressed", "true");
  const search = page.getByLabel("Search libraries");
  const entry = (name: string) =>
    page
      .locator(".catalog-name")
      .filter({ has: page.getByText(name, { exact: true }) });

  // C++ programs can use what C lacks on the web.
  await search.fill("setjmp.h");
  await expect(entry("setjmp.h").locator(".unavailable")).toHaveCount(0);
  await search.fill("cJSON");
  await entry("cJSON").click();
  await page.getByRole("button", { name: "Open example" }).click();
  await expect(page.locator(".tab.current")).toContainText("data.cpp");
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("Ada: 3 4 5\nSum: 12");

  await language("C").click();
  await page.getByRole("button", { name: "Open example" }).click();
  await expect(page.locator(".tab.current")).toContainText("data.c");
  await search.fill("setjmp.h");
  await expect(entry("setjmp.h").locator(".unavailable")).toBeVisible();
});
