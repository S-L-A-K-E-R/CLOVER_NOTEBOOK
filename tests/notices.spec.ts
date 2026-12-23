import { expect, test } from "@playwright/test";

test("a message shows a check only when something worked", async ({ page }) => {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "app.c",
    mimeType: "text/plain",
    buffer: Buffer.from("int main(void){return 1;}"),
  });
  const notice = page.locator(".toast[data-kind]");
  await expect(notice).toContainText("Opened 1 file");
  await expect(notice.locator(".lucide-check")).toBeVisible();

  await page.keyboard.press("F8");
  await expect(notice).toContainText("Exited with code 1");
  await expect(notice.locator(".lucide-circle-x")).toBeVisible();

  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("int main(void){return missing;}");
  await page.keyboard.press("F8");
  await expect(notice).toContainText("undeclared identifier");
  await expect(notice.locator(".lucide-circle-x")).toBeVisible();

  // Nothing went wrong: there is just no name under the caret.
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("   ");
  await page.keyboard.press("F12");
  await expect(notice).toContainText("No workspace definition found");
  await expect(notice.locator(".lucide-info")).toBeVisible();
});
