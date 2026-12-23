import { expect, test } from "@playwright/test";

test("#include suggests library and workspace headers and closes the name", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "shapes.h",
    mimeType: "text/plain",
    buffer: Buffer.from("#define SIDES 4\n"),
  });
  await page.locator(".file-name", { hasText: "main.c" }).click();
  const code = page.locator(".cm-content").first();
  await code.click();
  await page.keyboard.press("Control+a");
  const list = page.locator(".cm-tooltip-autocomplete");
  await page.keyboard.type("#include <stdi");
  await expect(list.locator("li").first()).toContainText("stdi");
  await page.keyboard.type("o");
  await expect(list.locator("li").first()).toContainText("stdio.h");
  await page.keyboard.press("Tab");
  await expect(code).toContainText("#include <stdio.h>");

  await page.keyboard.type('\n#include "');
  await expect(list).toContainText("shapes.h");
  await page.keyboard.type("sha");
  await page.keyboard.press("Tab");
  await page.keyboard.type(
    '\nint main(void) { printf("sides=%d", SIDES); return 0;',
  );
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("sides=4");
  await expect(code).not.toContainText('""');
});
