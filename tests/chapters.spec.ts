import { test, expect } from "@playwright/test";
import { openExamples } from "./examples";
test("nested chapters keep independent folds, run hidden cells and preserve long inputs", async ({
  page,
}) => {
  await openExamples(page);
  const source = "// line\n".repeat(300) + "int x = 40;";
  const cells = [
    "# Start",
    source,
    "## Nested",
    "x += 2;",
    "# Results",
    'printf("%d", x);',
  ].map((source) => ({
    source,
    kind: source.startsWith("#") ? "markdown" : "code",
  }));
  await page.locator('input[type="file"]').setInputFiles({
    name: "fold.ccnb",
    mimeType: "text/plain",
    buffer: Buffer.from(
      JSON.stringify({ format: "clover-c-notebook", version: 1, cells }),
    ),
  });
  const cell = page.locator(".cell");
  await expect(cell).toHaveCount(6);
  await cell.nth(1).hover({ position: { x: 80, y: 10 } });
  await cell.nth(1).getByLabel("Fold code cell").click();
  await expect(cell.nth(1).locator(".editor")).toBeHidden();
  await cell.nth(2).getByLabel("Collapse chapter at cell 3").click();
  await cell.first().getByLabel("Collapse chapter at cell 1").click();
  await expect(cell.filter({ visible: true })).toHaveCount(3);
  await page.locator(".run button").first().click();
  await expect(cell.last().locator(".output pre")).toHaveText("42");
  await page.getByText("3 hidden cells").click();
  await expect(cell.nth(3)).toBeHidden();
  await expect(cell.nth(4)).toBeVisible();
  await page.getByText("1 hidden cell", { exact: true }).click();
  await expect(cell.nth(3)).toBeVisible();
  await cell.nth(1).getByText("Code · 301 lines").click();
  await expect(cell.nth(1).locator(".editor")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.keyboard.press("Control+Shift+s");
  const data = await (
    await import("node:fs/promises")
  ).readFile(await (await download).path(), "utf8");
  expect(JSON.parse(data).cells[1].source).toEqual(source);
});

test("search reveals the matching editor inside a folded chapter", async ({
  page,
}) => {
  await openExamples(page);
  await page.getByLabel("Collapse chapter at cell 1").click();
  const code = page.locator(".cm-content").first();
  await expect(code).toBeHidden();
  await page.keyboard.press("Control+Shift+f");
  await page.getByPlaceholder("Search all files").fill("double amplitude");
  await page.locator(".match").first().click();
  await expect(code).toBeVisible();
  await expect(code).toBeFocused();
  await expect(code).toBeInViewport();
});
