import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const source = [
  "int bonus = 2;",
  "int twice(int points) {",
  "  if (points > 0) return 2 * points;",
  "  return 0;",
  "}",
  "int main(void) {",
  "  int total = twice(bonus);",
  '  printf("%d", twice(total));',
  "  return 0;",
  "}",
].join("\n");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Code map" });
const details = (page: Page) =>
  page.getByRole("complementary", { name: "Symbol details" });
const diagram = (page: Page) =>
  page.getByRole("group", { name: "Code diagram" });
const selection = (page: Page) =>
  page.evaluate(() => window.getSelection()?.toString());
async function load(page: Page, name = "score.c", text = source) {
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from(text),
  });
  await expect(page.locator(".tab.current")).toContainText(name);
}
async function show(page: Page) {
  await button(page, "Code map").click();
  await expect(diagram(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await expect(page.locator(".plot canvas")).toBeVisible();
});

test("inspect nested calls and statements, then return to the exact source without running", async ({
  page,
}) => {
  await load(page);
  await show(page);
  await expect(button(page, "Function main")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(dialog(page)).toContainText(
    "2 functions · 3 variables · 3 call sites",
  );
  await expect(diagram(page)).toContainText("×2");
  await expect(details(page)).toContainText("Initializes total");
  await expect(details(page)).toContainText("Argument to printf");
  await expect(details(page)).toContainText("points ← bonus");
  await button(page, "Parameter points").click();
  await expect(details(page)).toContainText("Supplied by 2");
  await expect(details(page)).toContainText("points ← total");
  await button(page, "Function twice").click();
  await expect(details(page)).toContainText("Called by 2");
  await button(page, "Steps (3)").click();
  await expect(details(page)).toContainText("if (points > 0)");
  await details(page)
    .getByRole("button", { name: /return 2 \* points/ })
    .click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".cm-content")).toBeFocused();
  await expect.poll(() => selection(page)).toBe("return 2 * points;");
  await expect(page.locator(".terminal")).toHaveCount(0);
  await show(page);
  await button(page, "Open twice at score.c · L7 · column 15").click();
  await expect.poll(() => selection(page)).toBe("twice");
});

test("the context menu selects a bound symbol and search navigates the full map from focus mode", async ({
  page,
}) => {
  await load(page);
  const editor = page.locator(".cm-content");
  await editor.click();
  await editor.press("Control+End");
  await editor.press("ArrowUp");
  await editor.press("ArrowUp");
  await editor.press("End");
  for (let i = 0; i < 4; i++) await editor.press("ArrowLeft");
  await editor.press("Shift+F10");
  await page.getByRole("menuitem", { name: "Code map" }).click();
  await expect(button(page, "Local total")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(details(page)).toContainText("int total = twice(bonus)");
  await button(page, "Function twice").click();
  await button(page, "Focus").click();
  await expect(button(page, "External printf")).toHaveCount(0);
  const input = dialog(page).getByRole("searchbox");
  await input.fill("nonesuch");
  await expect(details(page)).toContainText("No symbols found");
  await input.press("Escape");
  await expect(input).toHaveValue("");
  await input.fill("PrINtf");
  await input.press("Enter");
  await expect(button(page, "External printf")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a filename or command…").fill("Code map");
  await page.keyboard.press("Enter");
  await expect(diagram(page)).toBeVisible();
});

test("zoom, drag and reset leave the current edit and undo stack intact", async ({
  page,
}) => {
  await load(page);
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("\nint unsaved;");
  await show(page);
  await expect(button(page, "Global unsaved")).toBeVisible();
  const view = () => diagram(page).getAttribute("viewBox");
  const home = await view();
  await button(page, "Zoom in").click();
  await expect.poll(view).not.toBe(home);
  await button(page, "Fit diagram").click();
  const card = button(page, "Function twice");
  const position = async () => (await card.boundingBox())!;
  const before = await position();
  const x = before.x + 45,
    y = before.y + 20;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y + 30, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(async () => (await position()).x - before.x)
    .toBeCloseTo(55, 0);
  await expect
    .poll(async () => (await position()).y - before.y)
    .toBeCloseTo(30, 0);
  await button(page, "Reset layout").click();
  await expect.poll(async () => (await position()).x).toBeCloseTo(before.x, 0);
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await card.press("ArrowRight");
  await expect.poll(async () => (await position()).x).toBeGreaterThan(before.x);
  await page.keyboard.press("Escape");
  await expect(editor).toContainText("int unsaved;");
  await editor.click();
  await page.keyboard.press("Control+z");
  await expect(editor).not.toContainText("int unsaved;");
  await show(page);
  await expect(button(page, "Global unsaved")).toHaveCount(0);
});

test("drag a variable out and back, or pin it with the keyboard, without changing its declaration", async ({
  page,
}) => {
  await load(page);
  await show(page);
  const variable = button(page, "Local total");
  const pin = button(page, "Pinned Local total");
  const original = (await variable.boundingBox())!;
  const canvas = (await diagram(page).boundingBox())!;
  async function drag(
    from: { x: number; y: number },
    to: { x: number; y: number },
  ) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();
  }
  const row = { x: original.x + 30, y: original.y + original.height / 2 };
  await drag(row, { x: canvas.x + canvas.width * 0.5, y: canvas.y + 60 });
  await expect(pin).toBeVisible();
  await expect(diagram(page)).toContainText("main uses total");
  const moved = (await pin.boundingBox())!;
  await drag({ x: moved.x + 50, y: moved.y + 20 }, row);
  await expect(pin).toHaveCount(0);
  await variable.click();
  await button(page, "Pin to map").press("Enter");
  await expect(pin).toBeVisible();
  await button(page, "Unpin from map").press("Enter");
  await expect(pin).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".cm-line")).toHaveText(source.split("\n"));
});

test("a map opens a folded notebook declaration and leaves saved output in place", async ({
  page,
}) => {
  await button(page, "Collapse chapter at cell 1").click();
  await show(page);
  await expect(button(page, "Cell 2")).toBeVisible();
  await expect(details(page)).toContainText("Argument to plot");
  await button(page, "Local amplitude").click();
  await expect(details(page)).toContainText("Cell 3");
  await details(page).getByTitle("Open in editor").click();
  const first = page.locator(".cm-content").first();
  await expect(first).toBeVisible();
  await expect(first).toBeFocused();
  await expect.poll(() => selection(page)).toBe("amplitude");
  await expect(page.locator(".plot canvas")).toBeVisible();
});

test("a project map follows header prototypes to a unique definition in another tab", async ({
  page,
}) => {
  await load(
    page,
    "extra.h",
    "/// Converts items to points.\nint triple(int arg);",
  );
  await load(page, "extra.c", "int triple(int x){return 3*x;}");
  await load(
    page,
    "driver.c",
    '#include "extra.h"\nint compute(void){return triple(4);}',
  );
  await show(page);
  await expect(button(page, "Prototype triple")).toBeVisible();
  await page.getByRole("checkbox", { name: "All C files" }).check();
  await button(page, "Function triple").click();
  await expect(details(page)).toContainText("int triple(int x)");
  await expect(details(page)).toContainText("Converts items to points.");
  await details(page).getByTitle("Open in editor").click();
  await expect(page.locator(".tab.current")).toContainText("extra.c");
  await expect.poll(() => selection(page)).toBe("triple");
});

test("the SVG is standalone, uses the current theme and only contains escaped text from a source file", async ({
  page,
}) => {
  await load(
    page,
    "safe.c",
    'int main(void){ const char *html = "<script>alert(1)</script>"; puts(html); }',
  );
  await button(page, "Toggle theme").click();
  await show(page);
  await button(page, "External puts").click();
  await expect(details(page)).toContainText("int puts(const char *text)");
  const pending = page.waitForEvent("download");
  await button(page, "Download SVG").click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe("safe.c.map.svg");
  const svg = await readFile(await file.path(), "utf8");
  expect(svg).toContain("&lt;script&gt;");
  expect(svg).toContain(">Calls</text>");
  expect(svg).toContain(">Uses</text>");
  expect(svg).not.toContain('role="button"');
  expect(svg).toContain(
    await page.evaluate(() =>
      document.documentElement.style.getPropertyValue("--accent"),
    ),
  );
  const data = await page.evaluate((text) => {
    const xml = new DOMParser().parseFromString(text, "image/svg+xml");
    return [
      xml.querySelectorAll("parsererror,script,foreignObject,[href]").length,
      xml.querySelectorAll("[data-card]").length,
    ];
  }, svg);
  expect(data).toEqual([0, 2]);
});

test("a large map stays searchable offline and reveals variables beyond the collapsed rows", async ({
  page,
  context,
}) => {
  const functions = Array.from(
    { length: 200 },
    (_, i) => "int item" + i + "(){return " + i + ";}",
  ).join("\n");
  const variables = Array.from(
    { length: 20 },
    (_, i) => "int value" + i + " = " + i + ";",
  ).join("\n");
  await load(
    page,
    "many.c",
    functions + "\nint main(){\n" + variables + "\nreturn item35()+value19;\n}",
  );
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await show(page);
  await expect(button(page, "Focus")).toBeDisabled();
  await expect(dialog(page)).toContainText("2 of 201 blocks");
  await expect(button(page, "Local value19")).toHaveCount(0);
  const input = dialog(page).getByRole("searchbox");
  await input.fill("value19");
  await input.press("Enter");
  await expect(button(page, "Local value19")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await input.fill("item199");
  await input.press("Enter");
  await expect(button(page, "Function item199")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(button(page, "Function main")).toHaveCount(0);
  await expect(details(page)).toContainText("No references in this map.");
});

test("empty, incomplete and C++ text documents have usable maps on small screens", async ({
  page,
}) => {
  await load(page, "blank.c", "");
  await button(page, "Code map").click();
  await expect(dialog(page)).toContainText("No symbols to map");
  await page.keyboard.press("Escape");
  await load(page, "broken.c", "int f(){return 2;} int missing(");
  await show(page);
  await expect(dialog(page)).toContainText("incomplete");
  await page.keyboard.press("Escape");
  await load(
    page,
    "demo.txt",
    "namespace app { int get(int x){return x;} } int main(){return app::get(3);}",
  );
  await button(page, "View").click();
  await page.getByRole("menuitemcheckbox", { name: "Hide icons" }).click();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 760 });
  await show(page);
  await expect(button(page, "Download SVG")).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Fit diagram")).toBeInViewport({ ratio: 1 });
  await button(page, "Function app::get").click();
  await expect(details(page)).toContainText("int get(int x)");
  const dimensions = await dialog(page).evaluate((el) => [
    el.clientWidth,
    el.scrollWidth,
  ]);
  expect(dimensions[0]).toBe(dimensions[1]);
  await page.setViewportSize({ width: 640, height: 360 });
  await expect
    .poll(async () => (await diagram(page).boundingBox())!.height)
    .toBeGreaterThan(150);
  await expect(button(page, "Function app::get")).toBeInViewport({ ratio: 1 });
});
