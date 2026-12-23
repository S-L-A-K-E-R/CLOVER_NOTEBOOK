import { test, expect, type Page } from "@playwright/test";
import { openExamples } from "./examples";
async function edit(page: Page, code: string, index = 0) {
  await page.locator(".cm-content").nth(index).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(code);
}
test("Clang offers only the matched members after dot and arrow and leaves Run working", async ({
  page,
}) => {
  await openExamples(page);
  await page
    .locator(".tab")
    .filter({ hasText: "main.c" })
    .locator("button")
    .first()
    .click();
  const prelude = `#include <stdlib.h>
#include <stdio.h>
typedef struct { int *values; size_t size; } dyn_arr_1D;
typedef struct { int unrelated; } Other;
int main(void) {
  dyn_arr_1D *data = malloc(sizeof *data);
  dyn_arr_1D local = {0};
`;
  await edit(page, prelude + "  data");
  await page.keyboard.type("->");
  const list = page.locator(".cm-tooltip-autocomplete");
  await expect(list).toContainText("values");
  await expect(list).toContainText("size_t");
  await expect(list).not.toContainText("unrelated");
  await page.keyboard.type("si");
  await expect(list.locator("li")).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(page.locator(".cm-content")).toContainText("data->size");
  await page.keyboard.insertText(" = 42;\n  local");
  await page.keyboard.type(".");
  await expect(list).toContainText("size");
  await page.keyboard.press("Escape");
  await page.keyboard.insertText(
    'size = data->size; printf("%zu", local.size); free(data); return 0; }',
  );
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("42");
});
test("nested arrays, headers and notebook declarations supply fields, including manual completion", async ({
  page,
}) => {
  await openExamples(page);
  const notebook = JSON.stringify({
    format: "clover-c-notebook",
    version: 1,
    cells: [
      {
        kind: "declarations",
        source: '#include "types.h"\ntypedef struct { Entry items[3]; } Box;',
      },
      { kind: "code", source: "Box box;" },
      { kind: "code", source: "box.items[1]" },
    ],
  });
  await page.locator('input[type="file"]').setInputFiles([
    {
      name: "types.h",
      mimeType: "text/plain",
      buffer: Buffer.from("typedef union {float price; int count;} Entry;"),
    },
    {
      name: "members.ccnb",
      mimeType: "text/plain",
      buffer: Buffer.from(notebook),
    },
  ]);
  await expect(page.locator(".tab.current")).toContainText("members.ccnb");
  await page.locator(".cm-content").nth(2).click();
  await page.keyboard.press("End");
  await page.keyboard.type(".");
  const list = page.locator(".cm-tooltip-autocomplete");
  await expect(list).toContainText("price");
  await expect(list).toContainText("count");
  await expect(list).not.toContainText("items");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+Space");
  await expect(list).toContainText("price");
});

test("shadowed members, cancelled queries and Ctrl+Space use the current scope", async ({
  page,
}) => {
  await openExamples(page);
  await page
    .locator(".tab")
    .filter({ hasText: "main.c" })
    .locator("button")
    .first()
    .click();
  const prelude = `#include <stdlib.h>
typedef struct { int outer; } A;
typedef struct { double inner; } B;
int main(void) { A obj; { B obj; /* 東京 */ obj`;
  await edit(page, prelude);
  await page.keyboard.type(".");
  await page.waitForEvent("worker", { timeout: 3000 }).catch(() => {});
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(prelude + " .inner = 2; } obj");
  await page.keyboard.type(".");
  const list = page.locator(".cm-tooltip-autocomplete");
  await expect(list).toContainText("outer");
  await expect(list).not.toContainText("inner");
  await page.keyboard.press("Escape");
  await edit(page, prelude);
  await page.keyboard.type(".");
  await expect(list).toContainText("inner");
  await expect(list).not.toContainText("outer");
  await page.keyboard.press("Escape");
  await page.keyboard.insertText("inner = 2; } mall");
  await page.keyboard.press("Control+Space");
  await expect(list).toContainText("malloc");
  await expect(list).toContainText("void *");
});
