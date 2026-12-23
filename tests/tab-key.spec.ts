import { expect, test } from "@playwright/test";

test("Tab pushes the rest of a line, and whole lines once something is selected", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByTitle("main.c", { exact: true }).first().click();
  const editor = page.locator(".cm-content").first();
  const lines = page.locator(".cm-line");
  const text = async () => (await lines.allTextContents()).join("\n");
  await editor.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("int a = 1;\nint total = 2;");

  // Before the equals sign of the second line.
  await page.keyboard.press("Home");
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Tab");
  await expect.poll(text).toBe("int a = 1;\nint total   = 2;");
  await page.keyboard.press("Control+z");
  await expect.poll(text).toBe("int a = 1;\nint total = 2;");

  // Two characters selected in the middle of the line.
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Tab");
  await expect.poll(text).toBe("int a = 1;\n    int total = 2;");
  await page.keyboard.press("Shift+Tab");
  await expect.poll(text).toBe("int a = 1;\nint total = 2;");
  await expect(editor).toBeFocused();
});
