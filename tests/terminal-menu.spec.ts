import { test, expect, type Page } from "@playwright/test";

const asks = `#include <stdio.h>
int main(void) {
  char line[64];
  puts("first line");
  while (fgets(line, sizeof line, stdin)) printf("got [%s]", line);
}`;

async function run(page: Page) {
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "menu.c",
      mimeType: "text/plain",
      buffer: Buffer.from(asks),
    });
  await expect(page.locator(".tab.current")).toContainText("menu.c");
  await page.keyboard.press("F8");
  await expect(page.getByLabel("Program input")).toBeVisible();
}
const rightClick = (page: Page) =>
  page
    .locator(".console")
    .click({ button: "right", position: { x: 160, y: 12 } });
const choose = (page: Page, name: string | RegExp) =>
  page.getByRole("menuitem", { name }).click();
const clipboard = (page: Page) =>
  page.evaluate(() => navigator.clipboard.readText());

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./");
  await expect(page.locator(".app")).toBeVisible();
  if (!(await page.locator(".terminal").count()))
    await page.getByLabel("Toggle terminal").click();
});

test("a right click turns the plants off and on, as in Settings", async ({
  page,
}) => {
  const plants = page.locator(".terminal-life");
  const entry = page.getByRole("menuitemcheckbox", { name: "Plant animation" });
  await expect(plants).toHaveCount(1);
  await rightClick(page);
  await expect(entry).toBeChecked();
  // Nothing to copy or clear yet, and no program to paste into.
  const others = page.getByRole("menuitem");
  await expect(others).toHaveText([
    /^Copy.*C$/,
    /^Paste/,
    "Copy terminal",
    "Clear terminal",
  ]);
  for (const other of await others.all()) await expect(other).toBeDisabled();
  await entry.click();
  await expect(entry).toHaveCount(0);
  await expect(plants).toHaveCount(0);

  await page.keyboard.press("Control+,");
  await page
    .getByRole("button", { name: "Terminal", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Plants in the empty terminal" }),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "Done" }).click();

  await rightClick(page);
  await expect(entry).not.toBeChecked();
  await entry.click();
  await expect(plants).toHaveCount(1);

  await rightClick(page);
  await page.keyboard.press("Escape");
  await expect(entry).toHaveCount(0);
});

test("the menu copies, pastes and clears", async ({ page }) => {
  await run(page);
  const output = page.locator(".console .out").first();
  await output.selectText();
  await output.click({ button: "right" });
  await choose(page, /^Copy.*C$/);
  await expect.poll(() => clipboard(page)).toContain("first line");
  expect(await clipboard(page)).not.toContain("menu.c");

  await rightClick(page);
  await choose(page, "Copy terminal");
  await expect(page.getByText("Terminal copied")).toBeVisible();
  expect(await clipboard(page)).toContain("menu.c");

  const input = page.getByLabel("Program input");
  await input.fill("ab");
  await page.evaluate(() => navigator.clipboard.writeText("XY"));
  await rightClick(page);
  await choose(page, "Paste");
  await expect(input).toHaveValue("abXY");
  await expect(input).toBeFocused();
  await input.press("Control+z");
  await expect(input).toHaveValue("ab");

  // Several lines are reviewed first, as with the keyboard.
  await page.evaluate(() => navigator.clipboard.writeText("1\n2\n"));
  await rightClick(page);
  await choose(page, "Paste");
  await page.getByRole("button", { name: "Send 2 lines" }).click();
  await expect(page.locator(".console")).toContainText("got [ab1\n]");
  await input.press("Control+d");
  await expect(page.locator(".console .ok")).toBeVisible();

  await rightClick(page);
  await choose(page, "Clear terminal");
  await expect(page.locator(".ready-line")).toBeVisible();
});

test("the browser's own menu stays in the input line", async ({ page }) => {
  await run(page);
  const prevented = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate(
        (node) =>
          !node.dispatchEvent(
            new PointerEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              clientX: 100,
              clientY: 100,
            }),
          ),
      );
  expect(await prevented(".stdin input")).toBe(false);
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(await prevented(".console .out")).toBe(true);
  await expect(page.getByRole("menu")).toBeVisible();
});

test("the menu opens in the terminal's own window", async ({ page }) => {
  await page.getByLabel("Terminal position").click();
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "New window" }).click();
  const popup = await opened;
  await expect(popup.locator(".terminal-life")).toHaveCount(1);
  const { width, height } = await popup
    .locator(".console")
    .evaluate((node) => node.getBoundingClientRect());
  // Near the corner, where it must stay inside the window.
  await popup.locator(".console").click({
    button: "right",
    position: { x: width - 20, y: height - 8 },
  });
  const menu = popup.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);
  const inside = await menu.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const view = node.ownerDocument.defaultView!;
    return box.right <= view.innerWidth && box.bottom <= view.innerHeight;
  });
  expect(inside).toBe(true);
  await popup.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await rightClick(popup);
  await popup
    .getByRole("menuitemcheckbox", { name: "Plant animation" })
    .click();
  await expect(popup.locator(".terminal-life")).toHaveCount(0);
});
