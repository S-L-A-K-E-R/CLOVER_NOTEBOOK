import { test, expect } from "@playwright/test";
import { openExamples } from "./examples";

for (const name of ["main.c", "signals.ccnb"])
  test("search scopes and selection in " + name, async ({ page }) => {
    await openExamples(page);
    await page.locator(".tab").getByText(name).click();
    const editor = page.locator(".cm-content").nth(name.endsWith(".c") ? 0 : 1);
    const workspace = page.getByLabel("Search all files");
    const find = page.locator(".cm-search input[name=search]");
    await editor.click();
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Shift+End");
    const selected = () =>
      page.evaluate(() => window.getSelection()?.toString());
    const before = await selected();
    expect(before?.length).toBeGreaterThan(0);
    await page.keyboard.press("Control+Shift+f");
    await expect(workspace).toBeFocused();
    await expect(find).toHaveCount(0);
    await workspace.fill("printf");
    await page.keyboard.press("Escape");
    await expect(editor).toBeFocused();
    expect(await selected()).toBe(before);
    await page.keyboard.press("Control+f");
    await expect(find).toBeFocused();
    await expect(workspace).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(editor).toBeFocused();
    expect(await selected()).toBe(before);
    await page.keyboard.press("Control+f");
    await expect(find).toBeFocused();
    await page.keyboard.press("Control+Shift+f");
    await expect(workspace).toBeFocused();
    await expect(find).toHaveCount(0);
    await editor.focus();
    await page.keyboard.press("Control+Shift+f");
    await expect(workspace).toBeFocused();
    await page.keyboard.press("Control+f");
    await expect(workspace).toHaveCount(0);
    await expect(find).toBeFocused();
  });

test("moving to another cell never leaves two search panels open", async ({
  page,
}) => {
  await openExamples(page);
  const editors = page.locator(".cm-content");
  const find = page.locator(".cm-search input[name=search]");
  await editors.nth(0).click();
  await page.keyboard.press("Control+f");
  await expect(find).toBeFocused();
  await editors.nth(1).click();
  await page.keyboard.press("Control+f");
  await expect(find).toHaveCount(1);
  await expect(find).toBeFocused();
  await editors.nth(0).click();
  await page.keyboard.press("Control+Shift+f");
  await expect(page.getByLabel("Search all files")).toBeFocused();
  await expect(find).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(editors.nth(0)).toBeFocused();
});

test("shortcuts work from the moment the editor appears", async ({ page }) => {
  await openExamples(page);
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (!document.querySelector(".cm-content")) return;
      observer.disconnect();
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: ",", ctrlKey: true }),
      );
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible({
    timeout: 5000,
  });
});
