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
  await expect(page.locator(".rail-body")).not.toHaveAttribute("data-easing");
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
  await expect
    .poll(async () => (await rail.boundingBox())!.width)
    .toBeCloseTo(expanded.x, 1);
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

test("the navigation bar ends just after its longest title", async ({
  page,
}) => {
  // A width saved when the bar could be dragged further.
  await page.addInitScript(() => {
    if (!localStorage.getItem("clover.railWidth"))
      localStorage.setItem("clover.railWidth", "264");
  });
  await page.goto("./");
  const bar = page.locator(".rail-body");
  // The empty space after the longest title, in design pixels.
  const space = () =>
    bar.evaluate((node) => {
      const titles = [...node.querySelectorAll(".icon")].map((title) => {
        const range = document.createRange();
        range.selectNodeContents(title);
        return range.getBoundingClientRect().right;
      });
      const scale =
        parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
      return (node.getBoundingClientRect().right - Math.max(...titles)) / scale;
    });
  const expectFit = async () => {
    await expect.poll(space).toBeGreaterThan(8);
    await expect.poll(space).toBeLessThan(32);
  };
  await expectFit();
  await dragTo(page, 600);
  await expectFit();
  await divider(page).press("End");
  await expectFit();
  await page.setViewportSize({ width: 2560, height: 1240 });
  await expectFit();
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("menuitem", { name: "Zoom in" }).click();
  await expectFit();
  for (const name of ["Compact view", "Hide icons"]) {
    await page.getByRole("menuitemcheckbox", { name }).click();
    await expectFit();
  }
});
