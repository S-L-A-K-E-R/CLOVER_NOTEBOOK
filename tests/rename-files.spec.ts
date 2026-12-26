import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

const files = {
  "src/main.c": `#include <stdio.h>
#include "../include/list.h"
int main(void) {
    FILE *f = fopen("data/input.txt", "r");
    int n = 0;
    if (f) fscanf(f, "%d", &n);
    printf("total=%d", n + list());
    return 0;
}`,
  "src/list.c": '#include "../include/list.h"\nint list(void) { return 2; }\n',
  "include/list.h": "int list(void);\n",
  "data/input.txt": "40",
  Makefile: "app: src/main.c src/list.c include/list.h\n\tcc $^\n",
  "README.md": "See [the header](include/list.h).\n",
};

const row = (page: Page, path: string) =>
  page
    .locator(".folder-row, .file-row")
    .filter({ has: page.getByTitle(path, { exact: true }) });
const choose = async (page: Page, path: string, action: string) => {
  await row(page, path).click({ button: "right" });
  await page.getByRole("menuitem", { name: action, exact: true }).click();
};

test.beforeEach(async ({ page }) => {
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
});

test("renaming a header updates its users, except the ones left out", async ({
  page,
}) => {
  await choose(page, "include/list.h", "Rename");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Files that use it")).toHaveCount(0);
  await dialog.getByLabel("File name").fill("queue.h");
  await expect(dialog).toContainText("Update 4 paths");
  await expect(dialog).toContainText('#include "../include/queue.h"');
  await dialog.getByLabel(/README\.md/).uncheck();
  await dialog.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(page.getByText("Updated 3 paths in 3 files")).toBeVisible();

  await expect(page.locator(".cm-content").first()).toContainText(
    '#include "../include/queue.h"',
  );
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("total=42");
  await row(page, "Makefile").click();
  await expect(page.locator(".cm-content").first()).toContainText(
    "include/queue.h",
  );

  await page.getByRole("button", { name: "History", exact: true }).click();
  const history = page.locator(".history-steps");
  await expect(history).toContainText("Updated paths in main.c");
  await expect(history).toContainText("list.h → queue.h");
});

test("dragging a folder asks first, and the program still runs", async ({
  page,
}) => {
  await row(page, "data").dragTo(row(page, "src"));
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Move to")).toHaveValue("src");
  await expect(dialog).toContainText('fopen("src/data/input.txt", "r")');
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(row(page, "src/data/input.txt")).toBeVisible();
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("total=42");

  // Everything in the folder moves deeper, so its own includes change.
  await choose(page, "src", "Rename");
  await dialog.getByLabel("Folder name").fill("code");
  await expect(dialog).toContainText("code/main.c code/list.c include/list.h");
  await dialog.getByRole("button", { name: "Rename", exact: true }).click();
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("total=42");
});
