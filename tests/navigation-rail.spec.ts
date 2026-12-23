import { test, expect, type Page } from "@playwright/test";

const divider = (page: Page) =>
  page.getByRole("separator", { name: "Resize navigation bar" });

async function dragTo(page: Page, x: number) {
  const box = (await divider(page).boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 6 });
  await page.mouse.up();
}

test("dragging the navigation divider reveals every title and preserves the panel", async ({
  page,
}) => {
  await page.goto("./");
  const rail = page.locator(".rail");
  const labels = rail.locator("button span");
  await rail.getByLabel("Libraries").click();
  const search = page.getByLabel("Search libraries");
  await search.fill("malloc");
  const panel = page.locator(".sidebar");
  await expect(panel).toHaveCSS("width", "276px");
  const initial = (await panel.boundingBox())!;
  await expect(labels).toHaveCount(0);
  await dragTo(page, 150);
  await expect(labels).toHaveText(
    await rail
      .locator("button")
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute("title")!),
      ),
  );
  await expect(rail).toHaveCSS("width", "165px");
  // The narrowest open bar must still show every title in full.
  expect(
    await labels.evaluateAll((titles) =>
      titles.every((title) => title.scrollWidth <= title.clientWidth),
    ),
  ).toBe(true);
  await expect(search).toHaveValue("malloc");
  const expanded = (await panel.boundingBox())!;
  expect(expanded.width).toBe(initial.width);
  expect(expanded.x).toBeGreaterThan(initial.x);
  await page.reload();
  await expect(rail.getByText("Libraries")).toBeVisible();
  await expect(rail).toHaveCSS("width", expanded.x + "px");
  await dragTo(page, 70);
  await expect(labels).toHaveCount(0);
  await expect(rail).toHaveCSS("width", initial.x + "px");
});

test("keyboard and double-click toggle labels, with a temporary overlay on small screens", async ({
  page,
}) => {
  await page.goto("./");
  const labels = page.locator(".rail button span");
  await divider(page).press("ArrowRight");
  await expect(labels.first()).toBeVisible();
  await divider(page).press("ArrowLeft");
  await expect(labels).toHaveCount(0);
  await divider(page).dblclick();
  await expect(labels.first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(labels).toHaveCount(0);
  const editor = page.locator(".content");
  const before = await editor.boundingBox();
  await dragTo(page, 160);
  await expect(labels.first()).toBeVisible();
  expect(await editor.boundingBox()).toEqual(before);
  await page.mouse.click(350, 60);
  await expect(labels).toHaveCount(0);
  await dragTo(page, 160);
  await page.locator(".rail").getByText("Libraries").click();
  await expect(labels).toHaveCount(0);
  await expect(page.getByLabel("Search libraries")).toBeVisible();
  await page.setViewportSize({ width: 1200, height: 780 });
  await expect(labels.first()).toBeVisible();
});

test("shortcuts have the same short name in the navigation bar, Help and the dialog", async ({
  page,
}) => {
  await page.goto("./");
  const dialog = page.getByRole("dialog", { name: "Shortcuts", exact: true });
  await page
    .locator(".rail")
    .getByRole("button", { name: "Shortcuts", exact: true })
    .click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("menuitem", { name: "Shortcuts", exact: true }).click();
  await expect(dialog).toBeVisible();
});
