import { expect, test } from "@playwright/test";

test("ligatures are off at first, and a setting turns them on and keeps them", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "pairs.c",
      mimeType: "text/plain",
      buffer: Buffer.from("\n\n// a != b, a <= b, a -> b\n"),
    });
  await expect(page.locator(".tab.current")).toContainText("pairs.c");
  const line = page.locator(".cm-line").nth(2);
  const word = line.locator("span").first();
  await expect(word).toHaveCSS("font-variant-ligatures", "none");
  const apart = await line.screenshot();

  await page.keyboard.press("Control+,");
  const ligatures = page.getByRole("checkbox", { name: "Font ligatures" });
  await expect(ligatures).not.toBeChecked();
  await ligatures.check();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(word).toHaveCSS("font-variant-ligatures", "normal");
  // The font really draws the pairs differently.
  await expect
    .poll(async () => (await line.screenshot()).equals(apart))
    .toBe(false);

  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await expect(word).toHaveCSS("font-variant-ligatures", "normal");
});
