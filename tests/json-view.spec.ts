import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

const config = `{
  "name": "clover",
  "id": 9007199254740993,
  "nested": { "list": [1, 2.50, true, null], "empty": {} },
  "text": "<b>line\\n</b>"
}
`;
const numbers = JSON.stringify(Array.from({ length: 20000 }, (_, i) => i));

const row = (page: Page, text: string | RegExp) =>
  page.getByRole("treeitem", { name: text });
const tree = (page: Page) => page.getByRole("tree");
const openFile = (page: Page, path: string) =>
  page.locator(".sidebar").getByTitle(path, { exact: true }).click();
const showText = (page: Page) =>
  page.getByRole("button", { name: "Text", exact: true }).click();
const showTree = (page: Page) =>
  page.getByRole("button", { name: "Tree", exact: true }).click();

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "main.c": strToU8("int main(void) { return 0; }\n"),
        "config.json": strToU8(config),
        "broken.json": strToU8('{\n  "a": 1,\n}\n'),
        "numbers.json": strToU8(numbers),
      }),
    ),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await expect(page.locator(".tab.current")).toContainText("main.c");
});

test("fold a JSON file, edit it as text and come back", async ({ page }) => {
  await openFile(page, "config.json");
  await expect(row(page, '"id": 9007199254740993')).toBeVisible();
  await expect(row(page, "1: 2.50")).toBeVisible();
  await expect(row(page, String.raw`"<b>line\n</b>"`)).toBeVisible();

  const nested = row(page, '"nested": { 2 fields }');
  await expect(nested).toHaveAttribute("aria-expanded", "true");
  await nested.click();
  await expect(nested).toHaveAttribute("aria-expanded", "false");
  await expect(row(page, "1: 2.50")).toHaveCount(0);

  await showText(page);
  await expect(tree(page)).toHaveCount(0);
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type('"added": 7,');
  await showTree(page);
  await expect(row(page, '"added": 7')).toBeVisible();

  await page.getByRole("button", { name: "Collapse all" }).click();
  await expect(page.getByRole("treeitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Expand all" }).click();
  await expect(row(page, "1: 2.50")).toBeVisible();
});

test("a value and an error open at their place in the text", async ({
  page,
}) => {
  await openFile(page, "config.json");
  await row(page, "1: 2.50").dblclick();
  await expect(page.locator("footer")).toContainText("Ln 4, Col 27");

  await openFile(page, "broken.json");
  const problem = page.getByRole("region", { name: "broken.json" });
  await expect(problem).toContainText("Line 2, column 9: Remove the comma");
  await problem.getByRole("button", { name: "Go to the error" }).click();
  await expect(page.locator("footer")).toContainText("Ln 2, Col 9");
});

test("a long list stays quick and works with the keyboard", async ({
  page,
}) => {
  await openFile(page, "numbers.json");
  await expect(row(page, "[ 20,000 items ]")).toBeVisible();
  expect(await page.getByRole("treeitem").count()).toBeLessThan(200);

  await tree(page).focus();
  await page.keyboard.press("End");
  const last = row(page, "19999: 19999");
  await expect(last).toBeInViewport();
  await expect(last).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(row(page, "[ 20,000 items ]")).toBeInViewport();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("treeitem")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("footer")).toContainText("Ln 1, Col 2");

  // The fold and scroll positions survive a change of tab.
  await showTree(page);
  await tree(page).focus();
  await page.keyboard.press("End");
  await openFile(page, "main.c");
  await openFile(page, "numbers.json");
  await expect(last).toBeInViewport();
});
