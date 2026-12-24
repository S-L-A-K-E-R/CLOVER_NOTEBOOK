import { test, expect, type Page } from "@playwright/test";

const prints = (text: string) =>
  `#include <stdio.h>\nint main(void) { puts("${text}"); }`;
const life = (page: Page) => page.locator(".terminal-life");

async function run(page: Page, name: string, source: string) {
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(source),
    });
  await expect(page.locator(".tab.current")).toContainText(name);
  await page.keyboard.press("F8");
}
async function openTerminal(page: Page) {
  if (!(await page.locator(".terminal").count()))
    await page.getByLabel("Toggle terminal").click();
}
// The picture as it is now, to see whether it moves.
const picture = (page: Page) =>
  life(page)
    .locator("canvas")
    .first()
    .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".app")).toBeVisible();
  await openTerminal(page);
});

test("plants fill the empty terminal and make way for output", async ({
  page,
}) => {
  await expect(life(page)).toHaveAttribute("data-place", "all");
  const before = await picture(page);
  await expect.poll(() => picture(page)).not.toBe(before);

  await run(page, "short.c", prints("short"));
  await expect(page.locator(".console")).toContainText("short");
  await expect(page.locator(".console .ok")).toBeVisible();
  await expect(life(page)).toHaveAttribute("data-place", "side");

  await run(page, "long.c", prints("long ".repeat(60)));
  await expect(page.locator(".console")).toContainText("long long");
  await expect(page.locator(".console .ok")).toBeVisible();
  await expect(life(page)).toHaveAttribute("data-place", "none");

  // The input line has a button on the right.
  await run(
    page,
    "ask.c",
    "#include <stdio.h>\nint main(void) { return getchar() == 0; }",
  );
  const input = page.getByLabel("Program input");
  await expect(input).toBeVisible();
  await expect(life(page)).toHaveAttribute("data-place", "none");
  await input.press("Enter");
  await expect(life(page)).toHaveAttribute("data-place", "side");

  await page.getByLabel("Clear terminal").click();
  await expect(life(page)).toHaveAttribute("data-place", "all");
});

test("a setting turns the plants off and keeps them off", async ({ page }) => {
  await expect(life(page)).toHaveCount(1);
  await page.keyboard.press("Control+,");
  await page
    .getByRole("button", { name: "Terminal", exact: true })
    .last()
    .click();
  await page
    .getByRole("checkbox", { name: "Plants in the empty terminal" })
    .uncheck();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(life(page)).toHaveCount(0);
  await expect(page.locator(".ready-line")).toBeVisible();

  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await expect(page.locator(".app")).toBeVisible();
  await openTerminal(page);
  await expect(page.locator(".ready-line")).toBeVisible();
  await expect(life(page)).toHaveCount(0);
});

test("plants stand still for people who avoid motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator(".app")).toBeVisible();
  await openTerminal(page);
  await expect(life(page)).toHaveAttribute("data-place", "all");
  const before = await picture(page);
  await page.waitForTimeout(600);
  expect(await picture(page)).toBe(before);
});
