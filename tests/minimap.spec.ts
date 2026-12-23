import { expect, test, type Page } from "@playwright/test";

const longFile = Array.from(
  { length: 1500 },
  (_, i) => `int value_${i} = ${i}; // line ${i}`,
).join("\n");

async function openFile(page: Page, name: string, text: string) {
  await page.goto("./");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(text),
    });
  await expect(page.locator(".tab.current")).toContainText(name);
}
const map = (page: Page) => page.locator(".minimap");
const scrollTop = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => element.scrollTop);

// How many different colors are drawn
const colors = (page: Page) =>
  page.locator(".minimap canvas").evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
    return new Set(new Uint32Array(data.buffer)).size;
  });

test("the minimap of a file moves the code by click, drag and wheel", async ({
  page,
}) => {
  await openFile(page, "long.c", longFile);
  await expect(map(page)).toBeVisible();
  await expect.poll(() => colors(page)).toBeGreaterThan(3);
  const box = (await map(page).boundingBox())!;
  const slider = page.locator(".minimap-slider");
  const x = box.x + box.width / 2;

  // The middle of all the code is far down, and clicking it would scroll there.
  await page.locator(".cm-line").first().click();
  expect(await scrollTop(page, ".cm-scroller")).toBeLessThan(100);
  await page.mouse.click(x, box.y + box.height / 2);
  await expect.poll(() => scrollTop(page, ".cm-scroller")).toBeGreaterThan(500);
  await expect(page.locator(".cm-content")).toBeFocused();
  // The slider follows in the next frame.
  await expect
    .poll(async () => (await slider.boundingBox())!.y)
    .toBeGreaterThan(box.y + 50);

  const start = (await slider.boundingBox())!;
  const before = await scrollTop(page, ".cm-scroller");
  await page.mouse.move(x, start.y + 5);
  await page.mouse.down();
  await page.mouse.move(x, start.y + 105);
  await expect
    .poll(() => scrollTop(page, ".cm-scroller"))
    .toBeGreaterThan(before);
  await expect
    .poll(async () => Math.round((await slider.boundingBox())!.y - start.y))
    .toBeCloseTo(100, -1);
  await page.mouse.move(x, box.y + box.height + 400);
  await expect(page.locator(".cm-content")).toContainText("value_1499");
  await page.mouse.up();
  const end = await scrollTop(page, ".cm-scroller");
  await page.mouse.move(x, box.y + 50);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => scrollTop(page, ".cm-scroller")).toBeLessThan(end);
});

test("a long line stays readable beside the minimap", async ({ page }) => {
  await openFile(page, "wide.c", `// ${"word ".repeat(200)}\nint x;`);
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("End");
  await expect
    .poll(async () => {
      const cursor = await page.locator(".cm-cursor-primary").boundingBox();
      const box = await map(page).boundingBox();
      return cursor!.x > 0 && cursor!.x < box!.x;
    })
    .toBe(true);
});

test("a notebook has one minimap for all of its cells", async ({ page }) => {
  const cells = Array.from({ length: 30 }, (_, i) =>
    i % 2
      ? {
          kind: "code",
          source: `int a${i} = ${i};\n// TODO: check\nreturn a${i};`,
          output: { text: "done\n", series: [] },
        }
      : { kind: "markdown", source: `# Part ${i}\n\nSome text.` },
  );
  await openFile(
    page,
    "many.ccnb",
    JSON.stringify({ format: "clover-c-notebook", version: 1, cells }),
  );
  await expect(map(page)).toHaveCount(1);
  await expect.poll(() => colors(page)).toBeGreaterThan(5);
  const slider = page.locator(".minimap-slider");
  const box = (await map(page).boundingBox())!;
  const top = (await slider.boundingBox())!.y;
  // Waits until the notebook stops moving, which the mouse alone would not.
  await map(page).click({ position: { x: 20, y: box.height - 5 } });
  await expect
    .poll(() => scrollTop(page, ".notebook-scroll"))
    .toBeGreaterThan(300);
  await expect
    .poll(async () => (await slider.boundingBox())!.y)
    .toBeGreaterThan(top);
  // Folding a chapter shortens the map.
  await page.locator(".notebook-scroll").evaluate((e) => (e.scrollTop = 0));
  const drawn = () =>
    page
      .locator(".minimap canvas")
      .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await expect
    .poll(async () => (await slider.boundingBox())!.y)
    .toBeLessThanOrEqual(top);
  const open = await drawn();
  await page
    .getByRole("button", { name: "Collapse chapter at cell 1", exact: true })
    .click();
  await expect.poll(drawn).not.toBe(open);
});

test("the View menu hides the minimap and remembers it", async ({ page }) => {
  await openFile(page, "long.c", longFile);
  await expect(map(page)).toBeVisible();
  await page.getByRole("button", { name: "View", exact: true }).click();
  const option = page.getByRole("menuitemcheckbox", { name: "Minimap" });
  await expect(option).toHaveAttribute("aria-checked", "true");
  await option.click();
  await expect(option).toHaveAttribute("aria-checked", "false");
  await expect(map(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("main")).toContainText("Saved locally");
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText("value_0");
  await expect(map(page)).toHaveCount(0);
});

test("the minimap gives its room to the code on a narrow screen and follows the theme", async ({
  page,
}) => {
  await openFile(page, "long.c", longFile);
  await expect(map(page)).toBeVisible();
  const drawn = () =>
    page
      .locator(".minimap canvas")
      .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await expect.poll(() => colors(page)).toBeGreaterThan(3);
  const dark = await drawn();
  await page.keyboard.press("Control+k");
  await page
    .getByPlaceholder("Type a filename or command…")
    .fill("Toggle theme");
  await page.keyboard.press("Enter");
  await expect.poll(drawn).not.toBe(dark);
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(map(page)).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(map(page)).toBeVisible();
});
