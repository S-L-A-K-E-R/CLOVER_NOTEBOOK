import { test, expect, type Page } from "@playwright/test";

type Reading = number | null;

// Reads a value on every frame while something moves.
async function record(
  page: Page,
  read: () => Reading,
  action: () => Promise<void>,
) {
  await page.evaluate((source) => {
    const read = new Function(`return (${source})()`) as () => number | null;
    const readings: (number | null)[] = [];
    Object.assign(window, { readings, recording: true });
    (function frame() {
      readings.push(read());
      if ((window as unknown as { recording: boolean }).recording)
        requestAnimationFrame(frame);
    })();
  }, read.toString());
  await action();
  await settled(page);
  return page.evaluate(() => {
    const state = window as unknown as {
      readings: (number | null)[];
      recording: boolean;
    };
    state.recording = false;
    return state.readings;
  });
}

// Waits out two frames first, because a blend starts on the next frame.
async function settled(page: Page) {
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.effect?.getTiming().iterations === Infinity),
  );
  await expect(page.locator(".leaving")).toHaveCount(0);
}

const between = (values: Reading[], a: number, b: number) =>
  values.filter(
    (v) => v !== null && v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1,
  );

const editorEdge = () =>
  Math.round(document.querySelector("main")!.getBoundingClientRect().left);

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".plot canvas")).toBeVisible();
  await settled(page);
});

test("the sidebar slides and the editor follows it both ways", async ({
  page,
}) => {
  const open = await page.evaluate(editorEdge);
  const closing = await record(page, editorEdge, () =>
    page.keyboard.press("Control+b"),
  );
  const closed = closing.at(-1)!;
  expect(closed).toBeLessThan(open);
  expect(between(closing, open, closed).length).toBeGreaterThan(1);
  await expect(page.locator(".sidebar")).toHaveCount(0);
  const opening = await record(page, editorEdge, () =>
    page.keyboard.press("Control+b"),
  );
  expect(opening.at(-1)).toBe(open);
  expect(between(opening, open, closed).length).toBeGreaterThan(1);
});

test("toggling a panel faster than it moves leaves exactly one", async ({
  page,
}) => {
  const edge = await page.evaluate(editorEdge);
  for (let i = 0; i < 6; i++) await page.keyboard.press("Control+b");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Control+Backquote");
  await settled(page);
  await expect(page.locator(".sidebar")).toHaveCount(1);
  await expect(page.locator(".terminal")).toHaveCount(1);
  expect(await page.evaluate(editorEdge)).toBe(edge);
});

test("a closing dialog hands over the keyboard at once", async ({ page }) => {
  await page.locator(".file-name", { hasText: "main.c" }).click();
  const code = page.locator(".cm-content");
  await code.click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Control+,");
  await expect(page.getByRole("dialog")).toBeVisible();
  // Both keys arrive while the dialog is still fading.
  const during = await page.evaluate(() => {
    document
      .querySelector("dialog")!
      .dispatchEvent(new Event("cancel", { cancelable: true }));
    return new Promise<{ copies: number; open: number; focused: boolean }>(
      (done) =>
        requestAnimationFrame(() =>
          done({
            copies: document.querySelectorAll("dialog.leaving").length,
            open: document.querySelectorAll("dialog[open]").length,
            focused: !!document.activeElement?.closest(".cm-editor"),
          }),
        ),
    );
  });
  expect(during).toEqual({ copies: 1, open: 0, focused: true });
  await page.keyboard.insertText("// typed");
  await expect(code).toContainText("// typed");
  await settled(page);
  await expect(page.locator("dialog")).toHaveCount(0);
});

test("dragging the navigation bar uncovers its titles gradually", async ({
  page,
}) => {
  const divider = page.getByRole("separator", {
    name: "Resize navigation bar",
  });
  const box = (await divider.boundingBox())!;
  const y = box.y + box.height / 2;
  const icon = page.locator(".rail svg").first();
  const start = (await icon.boundingBox())!.x;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(85, y, { steps: 4 });
  const title = page.locator(".rail").getByText("Libraries");
  await settled(page);
  const partly = await title.evaluate((el) => +getComputedStyle(el).opacity);
  expect(partly).toBeGreaterThan(0.2);
  expect(partly).toBeLessThan(0.8);
  await page.mouse.move(150, y, { steps: 4 });
  await page.mouse.up();
  await settled(page);
  await expect(title).toHaveCSS("opacity", "1");
  expect((await icon.boundingBox())!.x).toBe(start);
});

test("moved cells and remaining tabs glide to their new places", async ({
  page,
}) => {
  const cell = page.locator(".cell").first();
  const id = await cell.getAttribute("data-cell");
  await cell.hover();
  const top = (await cell.boundingBox())!.y;
  const moving = await record(
    page,
    () => {
      const cell = document.querySelector(".cell:nth-of-type(2)");
      return cell && cell.getBoundingClientRect().top;
    },
    () => cell.getByLabel("Move cell down").click(),
  );
  const end = moving.at(-1)!;
  expect(end).toBeGreaterThan(top);
  expect(between(moving, top, end).length).toBeGreaterThan(1);
  await expect(page.locator(".cell").nth(1)).toHaveAttribute("data-cell", id!);

  const last = () =>
    [...document.querySelectorAll(".tab:not(.leaving)")]
      .at(-1)!
      .getBoundingClientRect().left;
  const from = await page.evaluate(last);
  const gliding = await record(page, last, () =>
    page
      .locator(".tab.current")
      .getByLabel(/^Close/)
      .click(),
  );
  expect(between(gliding, from, gliding.at(-1)!).length).toBeGreaterThan(1);
});

test("a section reopened while it closes is never shown twice", async ({
  page,
}) => {
  const folder = page.locator(".tree-root button").first();
  const files = await page.locator(".file-row").count();
  await folder.evaluate((button: HTMLElement) => button.click());
  await folder.evaluate((button: HTMLElement) => button.click());
  await expect(page.locator(".file-row")).toHaveCount(files);
  await settled(page);
  await expect(page.locator(".file-row")).toHaveCount(files);
});

test("changing the theme blends and still accepts clicks", async ({ page }) => {
  await page.locator(".rail").getByLabel("Toggle theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("Control+Backquote");
  await expect(page.locator(".terminal")).toBeVisible();
  await settled(page);
  await expect(page.locator("html")).not.toHaveAttribute("data-blending");
});

test("reduced motion makes every change immediate", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const moving = () =>
    page.evaluate(
      () =>
        document.getAnimations().length +
        document.querySelectorAll(".leaving").length,
    );
  const edge = await page.evaluate(editorEdge);
  const readings = await record(page, editorEdge, () =>
    page.keyboard.press("Control+b"),
  );
  expect(between(readings, edge, readings.at(-1)!)).toEqual([]);
  for (const key of ["Control+Backquote", "Control+,", "Escape", "Control+b"]) {
    await page.keyboard.press(key);
    expect(await moving()).toBe(0);
  }
  await page.locator(".rail").getByLabel("Toggle theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await moving()).toBe(0);
});
