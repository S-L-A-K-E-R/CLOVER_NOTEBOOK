import { readdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { FakeGitHub } from "./fakeGitHub";

const folder = (root: string) =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = `${entry.parentPath}/${entry.name}`;
        return [path.slice(root.length + 1), readFileSync(path, "utf8")];
      }),
  );
const example = folder("examples/library");
const zip = (name: string, files: Record<string, string>) => ({
  name,
  mimeType: "application/zip",
  buffer: Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries(files).map(([path, text]) => [path, strToU8(text)]),
      ),
    ),
  ),
});
const dialog = (page: Page) => page.getByRole("dialog");
const row = (page: Page, name: string) =>
  page
    .locator(".user-libraries .catalog-name")
    .filter({ has: page.getByText(name, { exact: true }) });
// The compiled files that the browser keeps.
const compiledFiles = (page: Page) =>
  page.evaluate(async () => {
    const cache = await caches.open("clover-user-libraries-llvm-22-v1");
    return (await cache.keys()).length;
  });
const terminal = (page: Page) => page.locator(".console");

async function openDialog(page: Page) {
  await page.getByRole("button", { name: "Add a library" }).first().click();
}
async function addZip(page: Page, file: ReturnType<typeof zip>) {
  await openDialog(page);
  await dialog(page).getByLabel("Choose a ZIP or files").setInputFiles(file);
  await dialog(page).getByRole("button", { name: "Add library" }).click();
}
async function openProgram(page: Page, name: string, text: string) {
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
  await expect(page.locator(".tab.current")).toContainText(name);
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await page.getByLabel("Libraries", { exact: true }).click();
});

test("a library from a ZIP compiles, runs, survives a reload and can be removed", async ({
  page,
}) => {
  await openDialog(page);
  await dialog(page)
    .getByLabel("Choose a ZIP or files")
    .setInputFiles(zip("greet-main.zip", example));
  await expect(dialog(page)).toContainText('#include "greet.h"');
  await expect(dialog(page)).toContainText("2 source files");
  await dialog(page).getByRole("button", { name: "Add library" }).click();
  await row(page, "greet").click();
  const details = page.locator(".user-libraries .catalog-detail");
  await expect(details).toContainText("It compiles.");
  await details.getByRole("button", { name: "Open example" }).click();
  await expect(page.locator(".tab.current")).toContainText("hello.c");
  await expect(row(page, "greet").getByLabel("Included")).toBeVisible();
  await page.keyboard.press("F8");
  await expect(terminal(page)).toContainText("Hello, Clover!");
  await expect(terminal(page)).toContainText("Welcome, library!!!");

  expect(await compiledFiles(page)).toBe(2);

  await page.reload();
  await page.getByLabel("Libraries", { exact: true }).click();
  await page.getByRole("button", { name: /^Your libraries/ }).click();
  await row(page, "greet").click();
  await details.getByRole("button", { name: "Remove" }).click();
  await dialog(page).getByRole("button", { name: "Remove" }).click();
  await expect(row(page, "greet")).toHaveCount(0);
  await expect.poll(() => compiledFiles(page)).toBe(0);
  await openProgram(page, "after.c", '#include "greet.h"\nint main(void) {}\n');
  await page.keyboard.press("F8");
  await expect(page.locator(".problems")).toContainText(
    "add that library under Libraries",
  );
});

test("a notebook uses a library, with its headers and parameters suggested", async ({
  page,
}) => {
  await addZip(page, zip("greet.zip", example));
  await openProgram(
    page,
    "book.ccnb",
    JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: [
        { kind: "code", source: '#include "greet.h"\ngreet("notebook");' },
      ],
    }),
  );
  await page.keyboard.press("F8");
  await expect(page.locator(".cell").first()).toContainText("Hello, notebook!");
  await openProgram(page, "use.c", "");
  await page.locator(".cm-content").first().click();
  await page.keyboard.type('#include "gre');
  const suggestion = page.locator(".cm-tooltip-autocomplete li").first();
  await expect(suggestion).toContainText("greet.h");
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.type("\nvoid f(void) { greet(");
  await page.keyboard.press("Control+Shift+Space");
  await expect(page.locator(".cm-signature")).toContainText("const char *name");
});

test("mistakes in a library are shown where it is listed and when it runs", async ({
  page,
}) => {
  await addZip(
    page,
    zip("bad.zip", {
      "bad.h": "int bad(void);",
      "bad.c": "int bad(void) { oops }",
    }),
  );
  await expect(row(page, "bad")).toContainText("Error");
  await row(page, "bad").click();
  await expect(page.locator(".user-libraries pre")).toContainText(
    "bad (library)/bad.c:1:17",
  );
  await openProgram(
    page,
    "a.c",
    '#include "bad.h"\nint main(void) { return bad(); }\n',
  );
  await page.keyboard.press("F8");
  await expect(page.locator(".problems")).toContainText("oops");
  // Another program does not suffer.
  await openProgram(
    page,
    "b.c",
    '#include <stdio.h>\nint main(void) { puts("fine"); }\n',
  );
  await page.keyboard.press("F8");
  await expect(terminal(page)).toContainText("fine");
});

test("something that is no library is explained", async ({ page }) => {
  await openDialog(page);
  await dialog(page)
    .getByLabel("Choose a ZIP or files")
    .setInputFiles(zip("notes.zip", { "a.c": "int a;" }));
  await expect(dialog(page).getByRole("alert")).toContainText("no header");
  await dialog(page).getByLabel("Repository or link").fill("nonsense");
  await dialog(page).getByRole("button", { name: "Get" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText(
    "Enter a repository",
  );
});

test("the example is written in the workspace and added from there", async ({
  page,
}) => {
  await openDialog(page);
  await dialog(page).getByRole("button", { name: "C", exact: true }).click();
  await expect(
    page.locator(".file-row, .folder-row").filter({ hasText: "greet" }).first(),
  ).toBeVisible();
  await page.getByLabel("Libraries", { exact: true }).click();
  await openDialog(page);
  await dialog(page)
    .getByLabel("Folder of this workspace")
    .selectOption("greet");
  await dialog(page).getByRole("button", { name: "Use" }).click();
  await dialog(page).getByRole("button", { name: "Add library" }).click();
  await row(page, "greet").click();
  await expect(page.locator(".user-libraries .catalog-detail")).toContainText(
    "It compiles.",
  );
});

test("a folder on the computer is added as a library", async ({ page }) => {
  await openDialog(page);
  await dialog(page)
    .getByLabel("Choose a folder")
    .setInputFiles("examples/library");
  await expect(dialog(page)).toContainText("2 source files");
  await dialog(page).getByRole("button", { name: "Add library" }).click();
  await expect(row(page, "greet")).toContainText("1.0.0");
});

test("a library from a folder on GitHub is added and updated", async ({
  page,
}) => {
  const github = new FakeGitHub();
  github.path = "ada/things";
  github.isPrivate = false;
  const upload = (version: string) =>
    github.edit({
      "main.c": "int main(void) {}",
      ...Object.fromEntries(
        Object.entries(example).map(([path, text]) => [
          "libs/greet/" + path,
          text.replace('"1.0.0"', `"${version}"`),
        ]),
      ),
    });
  await upload("1.0.0");
  await page.route(
    /^https:\/\/(api\.github|raw\.githubusercontent)\.com\//,
    async (route) => {
      const answer = await github.fetch(route.request().url(), {
        method: route.request().method(),
      });
      await route.fulfill({
        status: answer.status,
        headers: { "access-control-allow-origin": "*" },
        body: Buffer.from(await answer.arrayBuffer()),
      });
    },
  );
  await openDialog(page);
  await dialog(page)
    .getByLabel("Repository or link")
    .fill("https://github.com/ada/things/tree/main/libs/greet");
  await page.keyboard.press("Enter");
  await dialog(page).getByRole("button", { name: "Add library" }).click();
  await expect(row(page, "greet")).toContainText("1.0.0");
  await upload("1.1.0");
  await row(page, "greet").click();
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(dialog(page)).toContainText("This replaces greet 1.0.0");
  await dialog(page).getByRole("button", { name: "Update library" }).click();
  await expect(row(page, "greet")).toContainText("1.1.0");
});

test("a C++ library: classes, a template and exceptions", async ({ page }) => {
  await addZip(page, zip("shapes-main.zip", folder("examples/library-cpp")));
  await row(page, "shapes").click();
  const details = page.locator(".user-libraries .catalog-detail");
  await expect(details).toContainText("For C++ only");
  await expect(details).toContainText("It compiles.");
  await details.getByRole("button", { name: "Open example" }).click();
  await expect(page.locator(".tab.current")).toContainText("areas.cpp");
  await page.keyboard.press("F8");
  await expect(terminal(page)).toContainText("Together: 49.5664");
  await expect(terminal(page)).toContainText("The radius can't be negative.");
});

test("a C program uses a C++ library through extern C", async ({ page }) => {
  await addZip(
    page,
    zip("words.zip", {
      "words.h": `#ifndef WORDS_H
#define WORDS_H
#ifdef __cplusplus
extern "C" {
#endif
int count_words(const char *text);
#ifdef __cplusplus
}
#endif
#endif
`,
      "words.cpp": `#include "words.h"
#include <sstream>
#include <string>
int count_words(const char *text) {
  std::istringstream in(text);
  int count = 0;
  for (std::string word; in >> word;) count++;
  return count;
}
`,
    }),
  );
  await row(page, "words").click();
  const details = page.locator(".user-libraries .catalog-detail");
  await expect(details).toContainText("It compiles.");
  await expect(details).not.toContainText("For C++ only");
  await openProgram(
    page,
    "count.c",
    '#include "words.h"\n#include <stdio.h>\nint main(void) {\n  printf("%d words\\n", count_words("one two  three"));\n}\n',
  );
  await page.keyboard.press("F8");
  await expect(terminal(page)).toContainText("3 words");
});

test("the C++ example is written in the workspace", async ({ page }) => {
  await openDialog(page);
  await dialog(page).getByRole("button", { name: "C++", exact: true }).click();
  await expect(
    page
      .locator(".file-row, .folder-row")
      .filter({ hasText: "shapes" })
      .first(),
  ).toBeVisible();
});
