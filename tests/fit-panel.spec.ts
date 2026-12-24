import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

// Double-clicking the edge of the side panel fits it to its names.

async function openProject(page: Page, files: string[], name = "project") {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: name + ".zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync(Object.fromEntries(files.map((path) => [path, strToU8("")]))),
    ),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await expect(page.locator(".tree-root")).toContainText(name);
}
const width = (page: Page) =>
  page
    .locator(".sidebar")
    .evaluate((panel) => panel.getBoundingClientRect().width);
async function fit(page: Page) {
  await page.locator(".side-size").dblclick();
  await expect(page.locator(".sidebar")).not.toHaveAttribute("data-easing");
}
// How many pixels of a name are missing.
const cutOff = (page: Page, path: string) =>
  page
    .locator(".files-scroll")
    .getByTitle(path, { exact: true })
    .locator("span")
    .last()
    .evaluate((name) => name.scrollWidth - name.clientWidth);

const long = "a_rather_long_name_for_a_source_file_of_a_project.c";

test("double-clicking the edge of the side panel shows whole names", async ({
  page,
}) => {
  await openProject(page, ["main.c", `src/${long}`], "advent_of_code_2026_c");
  await page.getByRole("button", { name: "Expand all folders" }).click();
  const usual = await width(page);
  const root = page.locator(".tree-root span").first();
  const rootCutOff = () =>
    root.evaluate((name) => name.scrollWidth - name.clientWidth);
  expect(await cutOff(page, `src/${long}`)).toBeGreaterThan(0);
  expect(await rootCutOff()).toBeGreaterThan(0);

  await fit(page);
  expect(await cutOff(page, `src/${long}`)).toBe(0);
  expect(await rootCutOff()).toBe(0);
  const fitted = await width(page);
  expect(fitted).toBeGreaterThan(usual);
  expect(fitted).toBeLessThan(620);
  await fit(page);
  expect(await width(page)).toBeCloseTo(fitted, 0);

  // Names in a closed folder do not count, so the panel becomes smaller.
  await page
    .locator(".files-scroll")
    .getByTitle("src", { exact: true })
    .click();
  await expect(page.locator(".file-row")).toHaveCount(1);
  await fit(page);
  expect(await width(page)).toBeLessThan(fitted - 50);
  expect(await rootCutOff()).toBe(0);
});

test("the side panel is never narrower than usual or wider than allowed", async ({
  page,
}) => {
  await openProject(page, ["a.c"], "b");
  const usual = await width(page);
  await fit(page);
  expect(await width(page)).toBeCloseTo(usual, 0);

  await openProject(page, ["m".repeat(90) + ".c"]);
  await fit(page);
  expect(await width(page)).toBeCloseTo(1440 * 0.45, 0);
});

test("a name far down in a big project counts too", async ({ page }) => {
  const files = Array.from({ length: 700 }, (_, i) => `src/file${i}.c`);
  await openProject(page, [...files, `src/z_${long}`]);
  await page.getByRole("button", { name: "Expand all folders" }).click();
  const last = page
    .locator(".files-scroll")
    .getByTitle(`src/z_${long}`, { exact: true });
  await expect(page.locator(".file-row").first()).toBeVisible();
  await expect(last).toHaveCount(0);
  await fit(page);
  await page
    .locator(".files-scroll")
    .evaluate((list) => list.scrollTo(0, list.scrollHeight));
  await expect(last).toBeInViewport();
  expect(await cutOff(page, `src/z_${long}`)).toBe(0);
  expect(await page.locator(".file-row").count()).toBeLessThan(120);
});
