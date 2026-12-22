import { test, expect } from "@playwright/test";

test("F8 runs, Shift+F8 stops and F5 stays with the browser", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "wait.c",
    mimeType: "text/plain",
    buffer: Buffer.from(
      '#include <stdio.h>\nint main(void){int n;puts("started");scanf("%d",&n);return 0;}',
    ),
  });
  await expect(page.locator(".tab.current")).toContainText("wait.c");
  await page.locator(".cm-content").click();

  // Dispatched rather than pressed, so the page is not really reloaded.
  const leftToBrowser = await page.locator(".cm-content").evaluate((editor) =>
    [
      { key: "F5" },
      { key: "F5", shiftKey: true },
      { key: "F5", ctrlKey: true },
    ].map((keys) =>
      editor.dispatchEvent(
        new KeyboardEvent("keydown", {
          ...keys,
          bubbles: true,
          cancelable: true,
        }),
      ),
    ),
  );
  expect(leftToBrowser).toEqual([true, true, true]);
  const run = page.locator(".run > button").first();
  await expect(run).toHaveAttribute("title", "Run (F8)");

  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("started");
  await expect(run).toHaveAttribute("title", "Stop (Shift+F8)");
  await page.keyboard.press("Shift+F8");
  await expect(run).toHaveAttribute("title", "Run (F8)");
});
