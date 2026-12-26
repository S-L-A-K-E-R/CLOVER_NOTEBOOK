import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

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
const output = (page: Page) => page.locator(".console");
async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Run", exact: true }).first().click();
  await page.getByRole("menuitem", { name: "Project settings…" }).click();
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
});

test("a project builds with the folders and defines of its Makefile", async ({
  page,
}) => {
  await openProject(page, {
    Makefile: 'CFLAGS = -Ilib/list/inc -DVERSION=\\"1.2\\"\n',
    "main.c":
      '#include <stdio.h>\n#include "list.h"\nint main(void) { printf("%s %d\\n", VERSION, first()); }\n',
    "lib/list/inc/list.h": "int first(void);\n",
    "lib/list/list.c": '#include "list.h"\nint first(void) { return LIMIT; }\n',
  });
  await file(page, "main.c").click();
  await openSettings(page);
  const dialog = page.getByRole("dialog", { name: "Project settings" });
  await expect(dialog).toContainText("Read from Makefile");
  await expect(dialog.getByRole("listitem")).toHaveText("lib/list/inc");
  await expect(dialog.getByLabel("Name")).toHaveValue("VERSION");
  await dialog.getByRole("button", { name: "Add a define" }).click();
  await page.keyboard.type("2nd");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("2nd is not a name");
  await dialog.getByLabel("Name").last().fill("LIMIT");
  await dialog.getByLabel("Value").last().fill("64");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(file(page, "clover-project.json")).toBeVisible();
  await page.keyboard.press("F8");
  await expect(output(page)).toContainText("1.2 64", { timeout: 60_000 });

  // The build file can take over again.
  await openSettings(page);
  await dialog.getByRole("button", { name: "Use those of Makefile" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(file(page, "clover-project.json")).toHaveCount(0);
});

test("Problems adds the folder of a header that the compiler does not find", async ({
  page,
}) => {
  await openProject(page, {
    "src/main.cpp":
      '#include <iostream>\n#include "shape.hpp"\nint main() { std::cout << "sides " << sides << "\\n"; }\n',
    "lib/shape/api/shape.hpp": "constexpr int sides = 6;\n",
  });
  await page.getByRole("button", { name: "Expand all folders" }).click();
  await file(page, "src/main.cpp").click();
  await page.keyboard.press("F8");
  const add = page.getByRole("button", {
    name: "Look for headers in lib/shape/api",
  });
  await expect(add).toBeVisible({ timeout: 60_000 });
  await add.click();
  await expect(file(page, "clover-project.json")).toBeVisible();
  await page.keyboard.press("F8");
  await expect(output(page)).toContainText("sides 6", { timeout: 60_000 });
});
