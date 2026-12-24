import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { strToU8, unzipSync, zipSync } from "fflate";

const binary = Uint8Array.from({ length: 256 }, (_, i) => i);
const project = {
  "src/café.c": strToU8(
    `#include <stdio.h>
int main(void) {
    FILE *f = fopen("assets/data.bin", "rb");
    int sum = 0, count = 0, c;
    if (!f) return 1;
    while ((c = fgetc(f)) != EOF) { sum += c; count++; }
    fclose(f);
    printf("%d bytes, sum %d\\n", count, sum);
    return 0;
}
`,
  ),
  "assets/data.bin": binary,
  Makefile: strToU8("all:\r\n\tcc main.c\r\n"),
  ".gitignore": strToU8("*.o\n"),
  "script.py": strToU8("print('hi')\n"),
};

const row = (page: Page, path: string) =>
  page.getByTitle(path, { exact: true });
async function downloaded(page: Page, action: () => Promise<void>) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    action(),
  ]);
  return new Uint8Array(await readFile(await download.path()));
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync(project)),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await expect(page.locator(".tab.current")).toContainText("café.c");
});

test("open every file of a project, run it and export it unchanged", async ({
  page,
}) => {
  await page
    .locator(".run")
    .getByRole("button", { name: "Run", exact: true })
    .click();
  await expect(page.locator(".console")).toContainText("256 bytes, sum 32640");

  await row(page, "script.py").click();
  await expect(page.locator(".cm-content")).toContainText("print('hi')");
  await expect(page.locator("footer")).toContainText("PY");
  await row(page, ".gitignore").click();
  await expect(page.locator(".cm-content")).toContainText("*.o");
  await row(page, "Makefile").click();
  await expect(page.locator(".cm-content")).toContainText("cc main.c");
  await expect(page.locator("footer")).toContainText("CRLF");

  await page.getByRole("button", { name: "Expand all folders" }).click();
  await row(page, "assets/data.bin").click();
  const view = page.getByRole("region", { name: "assets/data.bin" });
  await expect(view).toBeVisible();
  const contents = page.locator(".file-contents");
  await expect(contents).toContainText("256 bytes");
  await expect(page.locator(".cm-content")).toHaveCount(0);
  expect(
    await downloaded(page, () =>
      contents.getByRole("button", { name: "Download" }).click(),
    ),
  ).toEqual(binary);

  // Everything was opened, saved and restored. No byte may differ.
  await expect(page.locator(".saved")).toContainText("Saved locally");
  await page.reload();
  await expect(view).toBeVisible();
  const zip = await downloaded(page, async () => {
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: "Export workspace ZIP" }).click();
  });
  expect(unzipSync(zip)).toEqual(project);
});

test("editing a file with Windows line endings keeps them", async ({
  page,
}) => {
  await row(page, "Makefile").click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("clean:\n");
  expect(
    await downloaded(page, () => page.keyboard.press("Control+Shift+s")),
  ).toEqual(strToU8("all:\r\n\tcc main.c\r\nclean:\r\n"));
});
