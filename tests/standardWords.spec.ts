import { test, expect } from "@playwright/test";
import { openExamples } from "./examples";
test("C17 suggestions honor declared identifiers and offer missing headers with one undo", async ({
  page,
}) => {
  await openExamples(page);
  await page.locator(".tab").getByText("main.c").click();
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+a");
  // Wait for a positive match so a slow or unopened menu cannot satisfy
  // either negative assertion.
  await page.keyboard.insertText("int nullprobe = 1;\nint main(void){return ");
  await page.keyboard.type("nullp");
  const list = page.locator(".cm-tooltip-autocomplete");
  await expect(list).toContainText("nullprobe");
  await expect(list).not.toContainText("nullptr");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+Space");
  await expect(list).toContainText("nullprobe");
  await expect(list).not.toContainText("nullptr");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("int nullptr = 7;\nint main(void){return ");
  await page.keyboard.type("nullp");
  await expect(list).toContainText("nullptr");
  await page.keyboard.press("Tab");
  await expect(editor).toContainText("return nullptr");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("boo");
  await expect(list).toContainText("+ #include <stdbool.h>");
  await page.keyboard.press("Tab");
  await expect(editor).toContainText("#include <stdbool.h>");
  await page.keyboard.press("Control+z");
  await expect(editor).toHaveText("boo");
});
