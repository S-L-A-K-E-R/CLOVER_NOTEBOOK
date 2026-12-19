import { test, expect, type Page } from "@playwright/test";

async function load(page: Page, name: string, text: string | string[]) {
  const data =
    typeof text === "string"
      ? text
      : JSON.stringify({
          format: "clover-c-notebook",
          version: 1,
          cells: text.map((source) => ({ kind: "code", source })),
        });
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from(data),
  });
  await expect(page.locator(".tab.current")).toContainText(name);
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await expect(page.locator(".plot canvas")).toBeVisible();
});

test("inline errors follow the compiled cell, clear on edit and never enter the source", async ({
  page,
}) => {
  await load(page, "problem.ccnb", ["int n = 2;", "n += missing;"]);
  await page.locator(".run button").first().click();
  const messages = page.locator(".cm-inline-message.error");
  await expect(messages).toHaveCount(1);
  await expect(
    page.locator(".cell").nth(1).locator(".cm-inline-message"),
  ).toHaveAttribute("data-message", /missing/);
  await expect(page.locator(".cm-content").nth(1)).toHaveText("n += missing;");
  expect(
    await messages.evaluate((node) => getComputedStyle(node, "::after").content),
  ).toContain("missing");
  await page.locator(".cm-content").nth(1).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("n++;");
  await expect(messages).toHaveCount(0);
  await page.locator(".run button").first().click();
  await expect(page.locator(".run")).not.toHaveClass(/stop/);
  await expect(messages).toHaveCount(0);
});

test("inline warnings can be hidden without losing compiler diagnostics", async ({
  page,
}) => {
  await load(
    page,
    "warning.c",
    "int main(void) { int unused = 42; return 0; }",
  );
  await page.locator(".run button").first().click();
  await expect(page.locator(".cm-inline-message.warning")).toHaveAttribute(
    "data-message",
    /unused/,
  );
  await page.keyboard.press("Control+,");
  await page.getByRole("checkbox", { name: /Inline errors/ }).uncheck();
  await page.keyboard.press("Escape");
  await expect(page.locator(".cm-inline-message")).toHaveCount(0);
  await expect(page.locator(".cm-lintRange-warning")).toHaveCount(1);
});

test("parameter names require Alt and a caret or pointer inside a call", async ({
  page,
}) => {
  await load(
    page,
    "hint.c",
    "int sum(int left, int right){return left+right;}\nint main(void){return sum(12, 34);}",
  );
  const editor = page.locator(".cm-content"),
    hints = page.locator(".cm-parameter-hint");
  await editor.click();
  await page.keyboard.press("Control+End");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await page.mouse.move(5, 5);
  await expect(hints).toHaveCount(0);
  await page.keyboard.down("Alt");
  await expect(hints).toHaveText(["left:", "right:"]);
  await page.keyboard.up("Alt");
  await expect(hints).toHaveCount(0);
  await page.keyboard.press("Control+Home");
  await page.keyboard.down("Alt");
  await expect(hints).toHaveCount(0);
  await editor.getByText("12", { exact: true }).hover();
  await expect(hints).toHaveCount(2);
  await page.keyboard.up("Alt");
  await expect(hints).toHaveCount(0);
  await expect(editor).toContainText("sum(12, 34)");
});
