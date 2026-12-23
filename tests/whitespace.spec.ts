import { test, expect } from "@playwright/test";
import { openExamples } from "./examples";

test("trailing spaces stay intact without warning highlights in cells and C files", async ({
  page,
}) => {
  await openExamples(page);
  for (const kind of ["mini", "full"]) {
    if (kind === "full")
      await page
        .locator(".tab")
        .filter({ hasText: "main.c" })
        .locator("button")
        .first()
        .click();
    const editor = page.locator(".editor." + kind).first();
    await editor.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("int x;   \n    \nint y;");
    expect(await editor.locator(".cm-line").allTextContents()).toEqual([
      "int x;   ",
      "    ",
      "int y;",
    ]);
    await expect(editor.locator(".cm-trailingSpace")).toHaveCount(0);
  }
});
