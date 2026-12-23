import { expect, test, type Locator, type Page } from "@playwright/test";

const longLine = `int total = ${"1 + ".repeat(200)}1;`;
const code = Array.from({ length: 6 }, () => longLine).join("\n");

async function open(page: Page, name: string, text: string) {
  await page.goto("./");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
  await expect(page.locator(".tab.current")).toContainText(name);
}

// Scrolls the code sideways and compares the picture of its line numbers
// before and after: code that shows through would change it.
async function expectNumbersCoverCode(
  page: Page,
  scroller: Locator,
  numbers: Locator,
) {
  await expect(scroller).toBeVisible();
  const box = (await numbers.boundingBox())!;
  const clip = { ...box, height: Math.min(box.height, 120) };
  const before = await page.screenshot({ clip, animations: "disabled" });
  await scroller.evaluate((element) => (element.scrollLeft = 300));
  expect(await scroller.evaluate((element) => element.scrollLeft)).toBe(300);
  expect((await numbers.boundingBox())!.x).toBeCloseTo(box.x, 0);
  const after = await page.screenshot({ clip, animations: "disabled" });
  expect(after.equals(before)).toBe(true);
}

test("line numbers of a file cover the code scrolled under them", async ({
  page,
}) => {
  await open(page, "wide.c", code);
  await expectNumbersCoverCode(
    page,
    page.locator(".editor.full .cm-scroller"),
    page.locator(".editor.full .cm-gutters"),
  );
});

test("line numbers of notebook cells cover the code scrolled under them", async ({
  page,
}) => {
  await open(
    page,
    "wide.ccnb",
    JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: [{ kind: "code", source: code }],
    }),
  );
  await expectNumbersCoverCode(
    page,
    page.locator(".cell .cm-scroller").first(),
    page.locator(".cell .cm-gutters").first(),
  );
});
