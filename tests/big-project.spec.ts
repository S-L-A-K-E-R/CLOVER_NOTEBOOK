import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

// Long lists only create the rows near the visible part.

const number = (i: number) => String(i).padStart(3, "0");

async function openProject(page: Page, files: Record<string, string>) {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync(
        Object.fromEntries(
          Object.entries(files).map(([path, text]) => [path, strToU8(text)]),
        ),
      ),
    ),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await page.getByRole("button", { name: "Expand all folders" }).click();
}
const manyFiles = Object.fromEntries(
  Array.from({ length: 700 }, (_, i) => [
    `src/file${number(i)}.h`,
    `// TODO: task ${i}\n`,
  ]),
);
const files = (page: Page) => page.locator(".files-scroll");
const file = (page: Page, i: number) =>
  files(page).getByTitle(`src/file${number(i)}.h`, { exact: true });
const scrollTo = (page: Page, top: number) =>
  files(page).evaluate((element, y) => element.scrollTo(0, y), top);

test("the Explorer of a big project creates only the files in view", async ({
  page,
}) => {
  await openProject(page, manyFiles);
  await expect(file(page, 0)).toBeVisible();
  const rows = page.locator(".file-row");
  expect(await rows.count()).toBeLessThan(120);

  // The scrollbar covers all files, and the last one is at the end.
  const height = await rows
    .first()
    .evaluate((row: HTMLElement) => row.offsetHeight + 2);
  const { full, visible } = await files(page).evaluate((element) => ({
    full: element.scrollHeight,
    visible: element.clientHeight,
  }));
  expect(Math.abs(full - 701 * height)).toBeLessThan(20);
  await scrollTo(page, full);
  await expect(file(page, 699)).toBeInViewport();
  expect(await rows.count()).toBeLessThan(120);

  // No gap or jump anywhere: each row is where it belongs.
  for (const i of [50, 333, 601]) {
    await scrollTo(page, (i + 1) * height);
    await expect(file(page, i)).toBeInViewport();
    const offset = await file(page, i).evaluate(
      (name) =>
        name.getBoundingClientRect().top -
        name.closest(".files-scroll")!.getBoundingClientRect().top,
    );
    expect(Math.abs(offset)).toBeLessThan(6);
  }

  await file(page, 605).click();
  await expect(page.locator(".tab.current")).toContainText("file605.h");
  expect(visible).toBeGreaterThan(100);
});

test("a focused file stays usable after scrolling away from it", async ({
  page,
}) => {
  await openProject(page, manyFiles);
  await file(page, 3).focus();
  await scrollTo(page, 9000);
  await expect(file(page, 270)).toBeAttached();
  await expect(file(page, 3)).toBeFocused();
  await expect(file(page, 30)).not.toBeAttached();
  // The keyboard continues from there, and all files can still be selected.
  await page.keyboard.press("Control+a");
  await expect(page.locator(".selection-menu")).toHaveText("700 selected");
  await page.keyboard.press("Escape");
  await file(page, 3).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(file(page, 4)).toBeFocused();
  await expect(file(page, 4)).toBeInViewport();
});

test("a big project finds its tasks, and a long file its functions", async ({
  page,
}) => {
  const source = Array.from(
    { length: 900 },
    (_, i) => `int step_${i}(int x) {\n  return x + ${i};\n}\n`,
  ).join("");
  await openProject(page, { ...manyFiles, "main.c": source });
  const outline = page.locator(".outline");
  await expect(
    outline.getByRole("button", { name: "step_0()", exact: true }),
  ).toBeVisible();
  expect(await outline.getByRole("button").count()).toBeLessThan(120);
  await outline.evaluate((element) => element.scrollTo(0, 1e6));
  await outline
    .getByRole("button", { name: "step_899()", exact: true })
    .click();
  await expect(page.locator("footer")).toContainText("2698");

  await page.getByRole("button", { name: "TODO Explorer" }).click();
  await expect(
    page.getByRole("region", { name: "Workspace tasks" }).getByRole("status"),
  ).toHaveText("700 tasks · Showing first 500");
});
