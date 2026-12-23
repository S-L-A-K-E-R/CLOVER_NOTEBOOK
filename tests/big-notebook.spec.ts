import { expect, test, type Page } from "@playwright/test";

// The editors of a notebook are created when their cells come near the screen.

const cells = 120;
const source = (i: number) =>
  `int cell_${i}(int x) {\n\treturn x + ${i}; // ${"wide ".repeat(i % 3 ? 1 : 60)}\n}\n`;

async function openNotebook(page: Page) {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "big.ccnb",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          format: "clover-c-notebook",
          version: 1,
          cells: Array.from({ length: cells }, (_, i) => ({
            id: `cell-${i}`,
            kind: "declarations",
            source: source(i),
          })),
        }),
      ),
    });
  await expect(page.locator(".tab.current")).toContainText("big.ccnb");
  await expect(page.locator(".cell")).toHaveCount(cells);
}
const cell = (page: Page, i: number) => page.locator(".cell").nth(i);
const editors = (page: Page) => page.locator(".cell .cm-editor");
const sheetHeight = (page: Page) =>
  page.locator(".sheet").evaluate((sheet: HTMLElement) => sheet.offsetHeight);

test("a big notebook creates its editors near the screen, without moving", async ({
  page,
}) => {
  await openNotebook(page);
  await expect(cell(page, 0).locator(".cm-content")).toBeVisible();
  expect(await editors(page).count()).toBeLessThan(40);
  await expect(cell(page, 90).locator(".sleeping-code")).toContainText(
    "return x + 90;",
  );
  const before = await sheetHeight(page);
  // Go through the whole notebook, so that every editor gets created.
  for (let i = 0; i < cells; i += 5) {
    await cell(page, i).evaluate((element) => element.scrollIntoView());
    await expect(cell(page, i).locator(".cm-content")).toBeVisible();
  }
  await cell(page, cells - 1).evaluate((element) => element.scrollIntoView());
  await expect(editors(page)).toHaveCount(cells);
  expect(Math.abs((await sheetHeight(page)) - before)).toBeLessThan(3);
});

test("search, edits and undo reach a cell that was far away", async ({
  page,
}) => {
  await openNotebook(page);
  await expect(cell(page, 100).locator(".sleeping-code")).toBeAttached();
  await page.keyboard.press("Control+Shift+f");
  await page.locator("#workspace-search").fill("cell_100(");
  await page.locator(".match").click();
  const code = cell(page, 100).locator(".cm-content");
  await expect(code).toBeFocused();
  await expect(code).toBeInViewport();
  await page.keyboard.insertText("changed_100(");
  await expect(code).toContainText("int changed_100(int x)");
  await page.keyboard.press("Control+z");
  await expect(code).toContainText("int cell_100(int x)");

  // Cells that still have no editor keep their code in every way of saving.
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(cell(page, 60).locator(".sleeping-code")).toContainText(
    "return x + 60;",
  );
});

test("buttons of cells work on the present notebook", async ({ page }) => {
  await openNotebook(page);
  const code = cell(page, 1).locator(".cm-content");
  await code.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("int typed;");
  await cell(page, 1).getByRole("button", { name: "Duplicate cell" }).click();
  await expect(page.locator(".cell")).toHaveCount(cells + 1);
  await expect(cell(page, 2).locator(".cm-content")).toHaveText("int typed;");
  await cell(page, 2).hover();
  await cell(page, 2).getByRole("button", { name: "Move cell up" }).click();
  await cell(page, 1).hover();
  await cell(page, 1).getByRole("button", { name: "Delete cell" }).click();
  await expect(page.locator(".cell")).toHaveCount(cells);
  await expect(cell(page, 1).locator(".cm-content")).toHaveText("int typed;");
  await expect(cell(page, 2).locator(".cm-content")).toContainText("cell_2");
});
