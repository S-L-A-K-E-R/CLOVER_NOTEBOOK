import { expect, test, type Page } from "@playwright/test";

const long = "a long comment ".repeat(10).trim();
const csv = `time,sensor,note
0,1.5,"start, ""cold"""
1,22.25,${long}
2,3
`;

async function openFile(page: Page, name: string, text: string) {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "text/csv",
    buffer: Buffer.from(text),
  });
  await expect(page.locator(".tab.current")).toContainText(name);
}
const grid = (page: Page) => page.getByRole("grid");
const cell = (page: Page, text: string) =>
  grid(page).getByRole("gridcell", { name: text, exact: true });

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("a CSV file opens as a table and its text stays editable", async ({
  page,
}) => {
  await openFile(page, "log.csv", csv);
  await expect(
    grid(page).getByRole("columnheader", { name: "sensor" }),
  ).toBeVisible();
  await expect(cell(page, 'start, "cold"')).toBeVisible();
  await expect(page.locator(".csv-status")).toContainText("3 rows · 3 columns");

  // A cut value is shown in full once it is selected.
  await cell(page, "22.25").click();
  await page.keyboard.press("ArrowRight");
  const value = page.getByRole("region", { name: "Selected value" });
  await expect(value.locator("code")).toHaveText(long);
  await page.keyboard.press("Escape");
  await expect(value).toHaveCount(0);

  // The warning leads to the line that needs a change.
  await page.getByRole("button", { name: "Line 4 has 2 values" }).click();
  await expect(page.locator(".cm-activeLine")).toHaveText("2,3");
  await page.keyboard.press("End");
  await page.keyboard.insertText(",fixed");
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await expect(cell(page, "fixed")).toBeVisible();
  await expect(page.locator(".csv-warning")).toHaveCount(0);
});

test("copy a value and edit its line from the table", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openFile(page, "log.csv", csv);
  await cell(page, 'start, "cold"').click();
  await page.keyboard.press("Control+c");
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('start, "cold"');
  // A press on the header is not a press on the selected value.
  await grid(page).getByRole("columnheader", { name: "note" }).dblclick();
  await expect(grid(page)).toBeVisible();
  await cell(page, "22.25").dblclick();
  await expect(page.locator(".cm-activeLine")).toHaveText(`1,22.25,${long}`);
});

test("choose the separator and header, and filter rows", async ({ page }) => {
  await openFile(page, "prices.csv", "1,5;2,5\n3,5;4,5\n");
  await expect(cell(page, "1,5")).toBeVisible();
  const separator = page.getByRole("combobox", { name: "Column separator" });
  await expect(separator).toHaveValue(";");
  await separator.selectOption({ label: "Comma" });
  await expect(cell(page, "5;2")).toBeVisible();
  await separator.selectOption({ label: "Semicolon" });

  const header = page.getByRole("checkbox", { name: "Header row" });
  await expect(header).not.toBeChecked();
  await header.check();
  await expect(
    grid(page).getByRole("columnheader", { name: "1,5" }),
  ).toBeVisible();
  await header.uncheck();

  await page.keyboard.press("Control+f");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.keyboard.insertText("4,5");
  await expect(page.locator(".csv-status")).toContainText("1 of 2 rows");
  await expect(cell(page, "1,5")).toHaveCount(0);
  await expect(cell(page, "4,5")).toBeVisible();
});

test("a huge CSV file scrolls to its last row and column", async ({ page }) => {
  const wide = Array.from({ length: 2000 }, (_, i) => `c${i}`).join(",");
  const rows = Array.from({ length: 600_000 }, (_, i) => i);
  await openFile(page, "huge.csv", wide + "\n" + rows.join("\n") + "\n");
  await cell(page, "0").click();
  await page.keyboard.press("Control+End");
  await expect(
    grid(page).getByRole("columnheader", { name: "c1999" }),
  ).toBeVisible();
  await page.keyboard.press("Home");
  await expect(cell(page, "599999")).toBeInViewport({ ratio: 1 });
  await expect(cell(page, "599999")).toHaveAttribute("aria-selected", "true");
  // Only what is in view exists in the page.
  expect(await grid(page).getByRole("gridcell").count()).toBeLessThan(2000);
});
