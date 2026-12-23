import { expect, test } from "@playwright/test";

test("a crash is explained in the terminal, and the outline lists short functions", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "helper.c",
    mimeType: "text/plain",
    buffer: Buffer.from("int half(int n) { return n / 2; }\n"),
  });
  await expect(page.locator(".tab.current")).toContainText("helper.c");
  await expect(
    page.locator(".outline").getByRole("button", { name: "half()" }),
  ).toBeVisible();

  const terminal = page.locator(".console");
  await page.keyboard.press("F8");
  await expect(terminal).toContainText("This program has no main function.");

  const run = async (source: string) => {
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(source);
    await page.keyboard.press("F8");
  };
  await run(
    "int half(int n) { return 1 / n; }\nint main(void) { return half(0); }",
  );
  await expect(terminal).toContainText("Division by zero in half().");
  await run("#include <assert.h>\nint main(void) { assert(1 > 2); return 0; }");
  await expect(terminal).toContainText("Assertion failed: 1 > 2");
  await expect(terminal).toContainText("abort() or a failed assert()");
});
