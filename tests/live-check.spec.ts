import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { openExamples } from "./examples";

async function openProject(page: Page, files: Record<string, string>) {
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
}
const file = (page: Page, path: string) =>
  page
    .locator(".file-row")
    .filter({ has: page.getByTitle(path, { exact: true }) });
const errors = (page: Page) => page.locator(".cm-lintRange-error");
const message = (page: Page) => page.locator(".cm-inline-message.error");
const slow = { timeout: 20_000 };

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
});

test("mistakes show while typing, and leave once corrected", async ({
  page,
}) => {
  await openProject(page, {
    "main.c": '#include "list.h"\nint main(void) { return first(); }\n',
    "list.h": "#pragma once\nint first(void);\n",
    "app.cpp": "#include <vector>\n",
  });
  await file(page, "main.c").click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("int second(void) { return missing; }");
  await expect(errors(page)).toHaveText("missing", slow);
  await expect(message(page)).toHaveAttribute(
    "data-message",
    "use of undeclared identifier 'missing'",
  );
  // The panel stays closed, and only the count tells.
  await expect(page.locator(".problems")).toHaveCount(0);
  await expect(page.getByTitle("Problems")).toHaveText("10");
  await page.keyboard.press("Home");
  await page.keyboard.type("int missing; ");
  await expect(errors(page)).toHaveCount(0, slow);
  await expect(page.getByTitle("Problems")).toHaveText("00");

  // A header is read as a part of the program that includes it.
  await file(page, "list.h").click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("int first(int);");
  await expect(errors(page)).toHaveText("first", slow);

  await file(page, "app.cpp").click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("std::vector<int> v = 3;");
  await expect(errors(page)).toHaveText("v", slow);

  await page.keyboard.press("Control+,");
  await page.getByLabel("Find mistakes while you type").uncheck();
  await expect(errors(page)).toHaveCount(0);
});

test("a mistake in a notebook shows in its cell", async ({ page }) => {
  await openExamples(page);
  const cells = page.locator(".editor.mini:not(.asleep)");
  const cell = cells.filter({ hasText: "printf" }).first();
  await cell.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("\nnowhere();");
  await expect(errors(page)).toHaveText("nowhere", slow);
  await expect(cell.locator(".cm-lintRange-error")).toHaveCount(1);
});
