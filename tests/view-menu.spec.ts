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
