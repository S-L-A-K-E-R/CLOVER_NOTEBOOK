import { test, expect } from "@playwright/test";
import { openExamples } from "./examples";

test("the autosave reminder is infrequent, polite and leaves focus in the editor", async ({
  page,
}) => {
  await openExamples(page);
  const editor = page.locator(".cm-content").first();
  await editor.click();
  const tip = page.locator(".save-tip");
  await page.clock.install();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Control+s");
  await expect(tip).toHaveCount(0);
  await page.clock.fastForward(61_000);
  await page.keyboard.press("Meta+s");
  await expect(tip).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Control+s");
  await expect(tip).toContainText("saves automatically in this browser");
  await expect(editor).toBeFocused();
  await expect(tip).toHaveCSS("pointer-events", "none");
  await page.clock.fastForward(4000);
  await expect(tip).toHaveCount(0);
  for (let i = 0; i < 6; i++) await page.keyboard.press("Control+s");
  await expect(tip).toHaveCount(0);
  await page.clock.fastForward(15 * 60_000);
  for (let i = 0; i < 5; i++) await page.keyboard.press("Meta+s");
  await expect(tip).toBeVisible();
});
test("failed local storage never prompts the user to rely on autosave", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "indexedDB", { value: undefined }),
  );
  await openExamples(page);
  await expect(page.locator(".saved.error")).toBeVisible();
  for (let i = 0; i < 6; i++) await page.keyboard.press("Control+s");
  await expect(page.locator(".save-tip")).toHaveCount(0);
});
