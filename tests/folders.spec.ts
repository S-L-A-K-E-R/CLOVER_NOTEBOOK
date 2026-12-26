import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { strToU8, unzipSync, zipSync } from "fflate";
import { skipSetup } from "./examples";

const item = (page: Page, name: string) =>
  page.getByRole("menuitem", { name, exact: true });
const folder = (page: Page, path: string) =>
  page
    .locator(".folder-row")
    .filter({ has: page.getByTitle(path, { exact: true }) });
const file = (page: Page, path: string) =>
  page
    .locator(".file-row")
    .filter({ has: page.getByTitle(path, { exact: true }) });
const output = (page: Page) => page.locator(".console");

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
const expandAll = (page: Page) =>
  page.getByRole("button", { name: "Expand all folders" }).click();
async function replaceSource(page: Page, text: string) {
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text);
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
});

test("create folders and files from right-click menus, then run with relative paths", async ({
  page,
}) => {
  const name = page.getByRole("textbox", { name: /^(File|Folder) name$/ });
  const dialog = page.getByRole("dialog");
  // The empty space below the files has a menu of its own.
  await page
    .locator(".files-scroll")
    .click({ button: "right", position: { x: 60, y: 160 } });
  await item(page, "New folder").click();
  await name.fill("include.h");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toContainText("can't end in a file extension");
  await name.fill("include");
  await name.press("Enter");
  await expect(folder(page, "include")).toBeVisible();

  await folder(page, "include").click({ button: "right" });
  await item(page, "New file").click();
  await expect(page.getByLabel("Location")).toHaveValue("include");
  await name.fill("answer.h");
  await name.press("Enter");
  await expect(page.locator(".tab.current")).toContainText("answer.h");
  await replaceSource(page, "#pragma once\n#define ANSWER 42\n");

  // A typed path creates the folders it needs.
  await page.getByRole("button", { name: "New file", exact: true }).click();
  await page.getByLabel("Location").selectOption("");
  await name.fill("src/app/main.c");
  await name.press("Enter");
  await skipSetup(page);
  await expect(folder(page, "src/app")).toBeVisible();
  await replaceSource(
    page,
    `#include <stdio.h>
#include "../../include/answer.h"
#include "include/answer.h"
int main(void) {
    FILE *out = fopen("include/result.txt", "w");
    if (!out) return 1;
    fprintf(out, "%d", ANSWER);
    fclose(out);
    printf("answer=%d", ANSWER);
    return 0;
}`,
  );
  await page.keyboard.press("F8");
  await expect(output(page)).toContainText("answer=42");
  await page
    .locator(".terminal")
    .getByRole("button", { name: /^Files/ })
    .click();
  await expect(page.locator(".terminal")).toContainText("include/result.txt");

  await expect(page.locator(".saved")).toContainText("Saved locally");
  await page.reload();
  await expandAll(page);
  await expect(file(page, "src/app/main.c")).toBeVisible();
  await expect(file(page, "include/answer.h")).toBeVisible();
});

test("a project ZIP keeps its folders, links sources across them and reads data", async ({
  page,
}) => {
  await openProject(page, {
    "src/main.c": `#include <stdio.h>
#include "../include/total.h"
int main(void) {
    FILE *f = fopen("data/input.txt", "r");
    int a, b;
    if (!f || fscanf(f, "%d %d", &a, &b) != 2) return 1;
    printf("total=%d", total(a, b));
    return 0;
}`,
    "src/math/total.c":
      '#include "../../include/total.h"\nint total(int a, int b) { return a + b; }\n',
    "include/total.h":
      '#pragma once\n#include "./parts/type.h"\ntype total(type a, type b);\n',
    "include/parts/type.h": "#pragma once\ntypedef int type;\n",
    "data/input.txt": "19 23",
    "lab/helper.h": "#define FROM_LAB 7\n",
    "lab/try.ccnb": JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: [
        {
          kind: "code",
          source: '#include "helper.h"\nprintf("lab=%d", FROM_LAB);',
        },
      ],
    }),
  });
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await expandAll(page);
  await page.keyboard.press("F8");
  // The other source is not linked yet. The suggestion names it by path.
  await expect(page.locator(".terminal")).toContainText("src/math/total.c");
  await page.locator(".menubar").getByText("Run").click();
  await item(page, "Compiler settings").click();
  await page.getByLabel(/Link all source files/).check();
  await page.keyboard.press("Escape");
  await page.keyboard.press("F8");
  await expect(output(page)).toContainText("total=42");

  await file(page, "lab/try.ccnb").locator(".file-name").click();
  await page.keyboard.press("F8");
  await expect(page.locator(".output pre")).toContainText("lab=7");

  // A problem in a header reached through "../" opens that header.
  await file(page, "include/total.h").locator(".file-name").click();
  await replaceSource(page, "#pragma once\nint total(int a, int b)\n");
  await file(page, "src/main.c").locator(".file-name").click();
  await page.keyboard.press("F8");
  await page
    .locator(".terminal button")
    .filter({ hasText: "include/total.h" })
    .first()
    .click();
  await expect(page.locator(".tab.current")).toContainText("total.h");

  const pending = page.waitForEvent("download");
  await page.locator(".tree-root").click({ button: "right" });
  await item(page, "Download workspace ZIP").click();
  const files = unzipSync(await readFile(await (await pending).path()));
  expect(Object.keys(files).sort()).toEqual([
    "data/input.txt",
    "include/parts/type.h",
    "include/total.h",
    "lab/helper.h",
    "lab/try.ccnb",
    "src/main.c",
    "src/math/total.c",
  ]);
});

test("rename, move, copy and delete folders without losing files", async ({
  page,
}) => {
  await openProject(page, {
    "main.c": "int main(void){return 0;}",
    "src/a.c": "int a;",
    "src/lib/b.h": "int b;",
    "docs/": "",
  });
  const dialog = page.getByRole("dialog");
  await expandAll(page);
  // An open folder stays open when it is renamed or moved.
  await folder(page, "src").locator(".file-name").focus();
  await page.keyboard.press("F2");
  await dialog.getByLabel("Folder name").fill("code");
  await page.keyboard.press("Enter");
  await expect(file(page, "code/lib/b.h")).toBeVisible();
  await expect(folder(page, "src")).toHaveCount(0);

  await folder(page, "code").click({ button: "right" });
  await item(page, "Move to…").click();
  await dialog.getByLabel("Move to").selectOption("code/lib");
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(dialog).toContainText("can't be moved into itself");
  await dialog.getByLabel("Move to").selectOption("docs");
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(file(page, "docs/code/a.c")).toBeVisible();

  await file(page, "main.c").dragTo(folder(page, "docs/code"));
  await expect(file(page, "docs/code/main.c")).toBeVisible();
  await folder(page, "docs/code/lib").dragTo(page.locator(".tree-root"));
  await expect(file(page, "lib/b.h")).toBeVisible();

  await folder(page, "lib").click({ button: "right" });
  await item(page, "Copy").click();
  await folder(page, "docs").click({ button: "right" });
  await item(page, "Paste").click();
  // A copy starts closed, like any folder that is new here.
  await folder(page, "docs/lib").locator(".file-name").click();
  await expect(file(page, "docs/lib/b.h")).toBeVisible();
  await folder(page, "lib").click({ button: "right" });
  await item(page, "Duplicate").click();
  await folder(page, "lib-2").locator(".file-name").click();
  await expect(file(page, "lib-2/b.h")).toBeVisible();

  await folder(page, "docs").click({ button: "right" });
  await item(page, "Delete").click();
  await expect(dialog).toHaveAccessibleName("Delete folder docs?");
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(folder(page, "docs")).toHaveCount(0);
  await expect(page.locator(".file-row")).toHaveCount(2);
  await page.getByRole("button", { name: "History", exact: true }).click();
  await page
    .getByRole("button", { name: /^Deleted main\.c.*docs\/code/ })
    .click();
  await page.getByRole("button", { name: "Explorer", exact: true }).click();
  await expect(file(page, "docs/code/main.c")).toBeVisible();
});

test("folders collapse, keep a selection and reveal the open file", async ({
  page,
}) => {
  await openProject(page, {
    "main.c": "int main(void){return 0;}",
    "one/util.h": "",
    "two/util.h": "",
  });
  await expandAll(page);
  await page.getByLabel("Select main.c", { exact: true }).check();
  await folder(page, "one").locator(".file-name").click();
  await expect(file(page, "one/util.h")).toHaveCount(0);
  await expect(page.locator(".file-row input:checked")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(file(page, "one/util.h")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Escape");

  await file(page, "two/util.h").locator(".file-name").click();
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a filename or command…").fill("one/util.h");
  await page.keyboard.press("Enter");
  await expect(file(page, "one/util.h")).toBeVisible();
  // Tabs with the same file name say which folder they come from.
  await expect(page.locator(".tab.current")).toContainText("one");
  await expect(page.locator(".tab").filter({ hasText: "two" })).toHaveCount(1);
});

test("folders start closed, and all collapse and expand at once", async ({
  page,
}) => {
  const explorer = page.locator(".sidebar");
  const collapse = explorer.getByRole("button", {
    name: "Collapse all folders",
  });
  const expand = explorer.getByRole("button", { name: "Expand all folders" });
  await expect(page.locator(".file-row").first()).toBeVisible();
  // Without folders there is nothing to collapse.
  await expect(collapse).toHaveCount(0);
  await expect(expand).toHaveCount(0);

  await openProject(page, {
    "src/main.c": "int main(void){return 0;}",
    "src/lib/b.h": "",
    "docs/c.md": "",
    "a.c": "",
  });
  // Even the folder of the file that opens with the project.
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await expect(page.locator(".folder-row")).toHaveCount(2);
  await expect(page.locator(".file-row")).toHaveCount(1);
  await expand.click();
  await expect(file(page, "src/lib/b.h")).toBeVisible();
  await collapse.click();
  await expect(page.locator(".folder-row")).toHaveCount(2);
  await expect(page.locator(".file-row")).toHaveCount(1);
  // The folders inside are closed too.
  await folder(page, "src").locator(".file-name").click();
  await expect(file(page, "src/main.c")).toBeVisible();
  await expect(file(page, "src/lib/b.h")).toHaveCount(0);

  // Any folder's menu acts on all of them.
  await folder(page, "docs").click({ button: "right" });
  await item(page, "Expand all folders").click();
  await expect(file(page, "src/lib/b.h")).toBeVisible();
  await expect(file(page, "docs/c.md")).toBeVisible();
  await page.locator(".tree-root").click({ button: "right" });
  await expect(item(page, "Expand all folders")).toBeDisabled();
  await item(page, "Collapse all folders").click();
  await expect(page.locator(".folder-row")).toHaveCount(2);
  await expand.click();
  await expect(file(page, "src/lib/b.h")).toBeVisible();

  // Opening a file still reveals it.
  await collapse.click();
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a filename or command…").fill("b.h");
  await page.keyboard.press("Enter");
  await expect(file(page, "src/lib/b.h")).toBeVisible();
  await expect(file(page, "docs/c.md")).toHaveCount(0);
});

test("mistakes in headers of the include folder are shown, in C and in C++", async ({
  page,
}) => {
  const header = "static inline int bad(void) { int *p = 3; return !p; }\n";
  const main = '#include "bad.h"\nint main(void) { return bad(); }\n';
  await openProject(page, {
    "include/bad.h": header,
    "src/main.c": main,
    "src/main.cpp": main,
  });
  await expandAll(page);
  for (const name of ["src/main.c", "src/main.cpp"]) {
    await file(page, name).click();
    await page.keyboard.press("F8");
    const problem = page.locator(".problems").getByText("include/bad.h:1");
    await expect(problem).toBeVisible();
    await problem.click();
    await expect(page.locator(".tab.current")).toContainText("bad.h");
  }
});
