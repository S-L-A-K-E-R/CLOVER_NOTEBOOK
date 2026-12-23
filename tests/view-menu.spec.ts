import { expect, test } from "@playwright/test";

test("the View menu holds only display options and the palette keeps the rest", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "View", exact: true }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitemcheckbox")).toContainText([
    "Compact view",
    "Hide icons",
    "Minimap",
  ]);
  await expect(
    menu.getByRole("menuitem", { name: "Focus view" }),
  ).toBeVisible();
  for (const name of [
    "Command palette",
    "Toggle sidebar",
    "Toggle terminal",
    "Search workspace",
    "Variables",
    "TODO Explorer",
    "Libraries",
    "History",
    "Extensions",
    "Toggle theme",
    "Toggle word wrap",
  ])
    await expect(menu.getByText(name, { exact: true })).toHaveCount(0);
  await page.locator(".curtain").click();

  const search = page.getByPlaceholder("Type a filename or command…");
  const rail = page.getByRole("navigation", { name: "Workspace navigation" });
  for (const name of [
    "GitHub",
    "Variables",
    "TODO Explorer",
    "Libraries",
    "History",
    "Extensions",
  ]) {
    await page.keyboard.press("Control+k");
    await search.fill(name);
    await page.keyboard.press("Enter");
    await expect(rail.getByRole("button", { name, exact: true })).toHaveClass(
      /\bon\b/,
    );
  }
  await page.keyboard.press("Control+k");
  for (const name of [
    "Toggle sidebar",
    "Toggle terminal",
    "Search workspace",
    "Toggle theme",
    "Toggle word wrap",
  ]) {
    await search.fill(name);
    await expect(page.locator(".commands button")).toHaveCount(1);
  }
});

test("the View menu stays open and still while its options are switched", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "View", exact: true }).click();
  const app = page.locator(".app");
  for (const [name, on, off] of [
    ["Compact view", "compact", "default"],
    ["Hide icons", "text", "compact"],
  ]) {
    const option = page.getByRole("menuitemcheckbox", { name });
    await option.hover();
    // The menu moves a few pixels while it opens.
    await page.waitForFunction(
      () => !document.querySelector(".app-menu")!.getAnimations().length,
    );
    const start = (await option.boundingBox())!;
    const x = start.x + start.width / 2,
      y = start.y + start.height / 2;
    // Click the same spot, as a person would.
    for (const checked of [true, false, true]) {
      await page.mouse.click(x, y);
      await expect(option).toHaveAttribute("aria-checked", String(checked));
      await expect(app).toHaveAttribute("data-density", checked ? on : off);
      expect(await option.boundingBox()).toEqual(start);
    }
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(app).toHaveAttribute("data-density", "text");
});
