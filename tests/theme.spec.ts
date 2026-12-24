import { test, expect, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const color = (page: Page, name: string) =>
  page.evaluate(
    (name) => document.documentElement.style.getPropertyValue("--" + name),
    name,
  );
async function openThemeSettings(page: Page) {
  await page.getByLabel("Settings", { exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await dialog.getByRole("button", { name: "Theme", exact: true }).click();
  return dialog;
}

test.beforeEach(async ({ page }) => {
  await openExamples(page);
  await expect(page.locator(".tab.current")).toContainText("signals.ccnb");
});

test("the theme follows the computer until one is chosen", async ({ page }) => {
  const root = page.locator("html");
  const saved = page.locator(".saved");
  await expect(root).toHaveAttribute("data-theme", "gray");
  await expect(saved).toHaveText("Saved locally");
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "light");

  // A color is a choice too: it belongs to the theme it was made for.
  const dialog = await openThemeSettings(page);
  await dialog.getByRole("button", { name: "Pink accent" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(saved).toHaveText("Saved locally");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "light");

  await page.getByLabel("Toggle theme", { exact: true }).click();
  await expect(root).toHaveAttribute("data-theme", "gray");
  await expect(saved).toHaveText("Saved locally");
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "gray");
});

test("Monokai Soft covers the app and survives a reload", async ({ page }) => {
  const root = page.locator("html");
  const dialog = await openThemeSettings(page);
  await dialog.getByRole("button", { name: "Monokai Soft" }).click();
  await expect(root).toHaveAttribute("data-theme", "monokai");
  await expect(page.locator(".rail-body")).toHaveCSS(
    "background-color",
    "rgb(53, 54, 47)",
  );
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "monokai");
  await page.getByLabel("Toggle theme", { exact: true }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
});

test("light and dark themes are listed apart", async ({ page }) => {
  const dialog = await openThemeSettings(page);
  const light = dialog.getByRole("group", { name: "Light themes" });
  const dark = dialog.getByRole("group", { name: "Dark themes" });
  await expect(light.getByRole("button")).toHaveText([
    /Light$/,
    /Meadow$/,
    /One Light$/,
    /Solarized Light$/,
    /Catppuccin Latte$/,
    /Rosé Pine Dawn$/,
  ]);
  await expect(dark.getByRole("button")).toHaveCount(7);
  await light.getByRole("button", { name: "Meadow" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "meadow");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
});

test("the theme button returns to the chosen presets, also after a reload", async ({
  page,
}) => {
  const root = page.locator("html");
  const toggle = page.getByLabel("Toggle theme", { exact: true });
  const dialog = await openThemeSettings(page);
  await dialog.getByRole("button", { name: "Solarized Light" }).click();
  await dialog.getByRole("button", { name: "Gray", exact: true }).click();
  await expect(root).toHaveAttribute("data-theme", "gray");
  await expect(root).toHaveCSS("color-scheme", "dark");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "gray");
  await toggle.click();
  await expect(root).toHaveAttribute("data-theme", "solarized-light");
  await expect(root).toHaveCSS("color-scheme", "light");
  await toggle.click();
  await expect(root).toHaveAttribute("data-theme", "gray");
});

test("custom colors apply to one theme, persist and reset", async ({
  page,
}) => {
  let dialog = await openThemeSettings(page);
  await dialog.getByRole("button", { name: "Dark", exact: true }).click();
  const reset = dialog.getByRole("button", { name: "Reset all" });
  await expect(reset).toBeDisabled();
  await dialog.getByRole("button", { name: "Pink accent" }).click();
  await dialog.getByLabel("Keywords", { exact: true }).fill("#ff0000");
  await expect.poll(() => color(page, "accent")).toBe("#ff86ac");
  await expect.poll(() => color(page, "keyword")).toBe("#ff0000");

  await dialog.getByRole("button", { name: "Light", exact: true }).click();
  await expect.poll(() => color(page, "keyword")).toBe("#7b3fb3");
  await dialog.getByRole("button", { name: "Dark", exact: true }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect.poll(() => color(page, "keyword")).toBe("#ff0000");

  dialog = await openThemeSettings(page);
  await dialog.getByRole("button", { name: "Reset color · Keywords" }).click();
  await expect.poll(() => color(page, "keyword")).toBe("#c7a2ff");
  await expect.poll(() => color(page, "accent")).toBe("#ff86ac");
  await dialog.getByRole("button", { name: "Reset all" }).click();
  await expect.poll(() => color(page, "accent")).toBe("#0ae2a2");
});

test("a color that disappears into the background shows a warning", async ({
  page,
}) => {
  const dialog = await openThemeSettings(page);
  const warning = dialog
    .getByRole("status")
    .filter({ hasText: "Hard to read" });
  await expect(warning).toHaveCount(0);
  await dialog.getByLabel("Comments", { exact: true }).fill("#15171d");
  await expect(warning).toContainText("Comments");
});

test("a plot redraws in the new theme's colors at once", async ({ page }) => {
  const plot = page.locator(".plot canvas").first();
  await expect(plot).toBeVisible();
  const has = (rgb: number[]) =>
    plot.evaluate((canvas: HTMLCanvasElement, [r, g, b]) => {
      const { data } = canvas
        .getContext("2d")!
        .getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === r && data[i + 1] === g && data[i + 2] === b)
          return true;
      return false;
    }, rgb);
  await expect.poll(() => has([55, 55, 55])).toBe(true);
  await page.getByLabel("Toggle theme", { exact: true }).click();
  await expect.poll(() => has([223, 229, 236])).toBe(true);
});
