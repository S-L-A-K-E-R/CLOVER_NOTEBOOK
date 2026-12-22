import { expect, test, type Page } from "@playwright/test";

const view = (page: Page) => page.locator(".file-contents");
const byte = (page: Page, offset: number) =>
  view(page).locator(`[role="gridcell"][data-offset="${offset}"]`);
const value = (page: Page, type: string) =>
  view(page)
    .locator("dl > div")
    .filter({ has: page.getByText(type, { exact: true }) })
    .locator("dd");

async function openBinary(page: Page, bytes: Uint8Array) {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "data.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(bytes),
  });
  await expect(page.locator(".tab.current")).toContainText("data.bin");
  await expect(byte(page, 0)).toBeVisible();
}

test("read, select and copy the bytes of a binary file", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const bytes = new Uint8Array(100);
  bytes.set([0x7f, 0x45, 0x4c, 0x46, 0x2a]);
  await openBinary(page, bytes);
  await expect(view(page).getByRole("row").nth(1)).toHaveText(
    /^00000000 ?7F454C462A(00){11}\.ELF\*\.{11}$/,
  );

  await byte(page, 4).click();
  await expect(value(page, "int32_t")).toHaveText("42");
  await view(page).getByLabel("Byte order").selectOption("big");
  await expect(value(page, "int32_t")).toHaveText("704643072");

  // Extend with the mouse, then with the keyboard.
  await byte(page, 1).click();
  await byte(page, 2).click({ modifiers: ["Shift"] });
  await page.keyboard.press("Shift+ArrowRight");
  await expect(view(page)).toContainText("3 bytes selected");
  // The values start at the first selected byte.
  await expect(value(page, "uint8_t")).toHaveText("69");
  await page.keyboard.press("Control+c");
  await expect(view(page).getByRole("status")).toHaveText("Copied 3 bytes.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "45 4C 46",
  );

  // The last row is short: moving down stops above it.
  await byte(page, 95).click();
  await page.keyboard.press("ArrowDown");
  await expect(byte(page, 95)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("Control+End");
  await expect(byte(page, 99)).toHaveAttribute("data-cursor", "true");
  await expect(value(page, "int16_t")).toHaveText("—");
  await page.keyboard.press("Control+a");
  await expect(view(page)).toContainText("100 bytes selected");
});

test("find and go to an offset in the largest file", async ({ page }) => {
  const bytes = new Uint8Array(4 * 1024 * 1024);
  bytes.set(new TextEncoder().encode("café"), 3_000_000);
  bytes.set([0xde, 0xad], bytes.length - 2);
  await openBinary(page, bytes);
  expect(await view(page).getByRole("row").count()).toBeLessThan(100);

  await byte(page, 0).click();
  await page.keyboard.press("Control+f");
  await page.keyboard.type("café");
  await page.keyboard.press("Enter");
  await expect(byte(page, 3_000_000)).toBeInViewport();
  await expect(view(page)).toContainText("5 bytes selected");

  await view(page).getByLabel("Find as").selectOption("hex");
  const find = view(page).getByLabel("Find in file");
  await find.fill("DE A");
  await find.press("Enter");
  await expect(view(page).getByRole("status")).toContainText("two hex digits");
  await find.fill("DE AD");
  await find.press("Enter");
  await expect(byte(page, bytes.length - 1)).toBeInViewport();

  await byte(page, bytes.length - 1).click();
  await page.keyboard.press("Control+g");
  await page.keyboard.type("0x100");
  await page.keyboard.press("Enter");
  await expect(byte(page, 0x100)).toBeInViewport();
  await expect(byte(page, 0x100)).toHaveAttribute("data-cursor", "true");
  await page.getByLabel("Go to offset").fill("400000");
  await page.keyboard.press("Enter");
  await expect(view(page).getByRole("status")).toContainText("003FFFFF");
});

test("a narrow window shows 8 bytes in each row", async ({ page }) => {
  await openBinary(page, new Uint8Array(64));
  await expect(
    view(page).getByRole("row").nth(1).getByRole("gridcell"),
  ).toHaveCount(16);
  await page.setViewportSize({ width: 420, height: 800 });
  await expect(
    view(page).getByRole("row").nth(1).getByRole("gridcell"),
  ).toHaveCount(8);
  const grid = view(page).getByRole("grid");
  expect(
    await grid.evaluate((e) => e.scrollWidth - e.clientWidth),
  ).toBeLessThanOrEqual(0);
});
