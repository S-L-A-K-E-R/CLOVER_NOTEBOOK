import { test, expect, type Page } from "@playwright/test";
import { openExamples } from "./examples";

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
  await openExamples(page);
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

test("NOTEBOOK slides in and out of the logo", async ({ page }) => {
  const wordWidth = () =>
    document.querySelector(".brand-extension")!.getBoundingClientRect().width;
  const open = await page.evaluate(wordWidth);
  const closing = await record(page, wordWidth, () =>
    page.locator(".file-name", { hasText: "main.c" }).click(),
  );
  expect(closing.at(-1)).toBe(0);
  expect(between(closing, open, 0).length).toBeGreaterThan(1);
  const opening = await record(page, wordWidth, () =>
    page.locator(".file-name", { hasText: "signals.ccnb" }).click(),
  );
  expect(opening.at(-1)).toBe(open);
  expect(between(opening, open, 0).length).toBeGreaterThan(1);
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
  // Closing a notebook keeps the page busy, which can hide a shorter glide.
  await chooseSpeed(page, "Home", "Very slow");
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

test("files below a folder glide when it closes and opens", async ({
  page,
}) => {
  await page.locator('input[type="file"]').setInputFiles(
    ["a.c", "b.c", "c.c"].map((name) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from("int x;"),
    })),
  );
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".file-name", { hasText: "a.c" }).press("F2");
  const dialog = page.getByRole("dialog");
  await dialog.locator("[data-focus]").fill("src/a.c");
  await dialog.getByRole("button", { name: "Rename" }).click();
  const folder = page.locator(".folder-row > .file-name");
  await expect(folder).toBeVisible();
  await settled(page);
  const last = () =>
    [...document.querySelectorAll(".file-row:not(.leaving)")]
      .at(-1)!
      .getBoundingClientRect().top;
  const open = await page.evaluate(last);
  const closing = await record(page, last, () => folder.click());
  const closed = closing.at(-1)!;
  expect(closed).toBeLessThan(open);
  expect(between(closing, open, closed).length).toBeGreaterThan(1);
  const opening = await record(page, last, () => folder.click());
  expect(opening.at(-1)).toBe(open);
  expect(between(opening, open, closed).length).toBeGreaterThan(1);

  // Reopened before the closing fade ends, the file must not appear twice.
  const shown = await folder.evaluate(async (button: HTMLElement) => {
    const copies = () =>
      [...document.querySelectorAll('.file-row [title="src/a.c"]')].map(
        (name) => !!name.closest(".leaving"),
      );
    const rendered = () => new Promise((resolve) => setTimeout(resolve));
    button.click();
    await rendered();
    const closed = copies();
    button.click();
    await rendered();
    return { closed, reopened: copies() };
  });
  expect(shown).toEqual({ closed: [true], reopened: [false] });
});

test("rows below a folded part of a JSON file glide, but not while scrolling", async ({
  page,
}) => {
  const items = Object.fromEntries(
    Array.from({ length: 90 }, (_, i) => ["item" + i, i]),
  );
  await page.locator('input[type="file"]').setInputFiles({
    name: "data.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ first: { a: 1, b: 2 }, ...items })),
  });
  const first = page.getByRole("treeitem", { name: "first" });
  await expect(first).toBeVisible();
  await settled(page);
  const below = () =>
    [...document.querySelectorAll(".json-row:not(.leaving)")]
      .find((row) => row.textContent!.includes("item0"))!
      .getBoundingClientRect().top;
  const open = await page.evaluate(below);
  const closing = await record(page, below, () => first.click());
  const closed = closing.at(-1)!;
  expect(closed).toBeLessThan(open);
  expect(between(closing, open, closed).length).toBeGreaterThan(1);

  const moving = await page.getByRole("tree").evaluate(async (tree) => {
    const drawn = () => tree.querySelector(".json-row")!.textContent;
    const before = drawn();
    tree.scrollTop = 1200;
    while (drawn() === before) await new Promise(requestAnimationFrame);
    return tree.getAnimations({ subtree: true }).length;
  });
  expect(moving).toBe(0);
});

test("a menu closed after zooming fades at the size it had", async ({
  page,
}) => {
  await page.getByRole("button", { name: "View", exact: true }).click();
  await settled(page);
  const width = () => {
    const menu = document.querySelector(".app-menu");
    return menu && menu.getBoundingClientRect().width;
  };
  const before = (await page.evaluate(width))!;
  await page.getByRole("menuitem", { name: "Zoom in" }).click();
  await page.getByRole("menuitem", { name: "Zoom in" }).click();
  await settled(page);
  expect(await page.evaluate(width)).toBeCloseTo(before, 0);
  const closing = await record(page, width, () =>
    page.keyboard.press("Escape"),
  );
  for (const size of closing.filter((value) => value !== null)) {
    expect(size).toBeLessThan(before + 1);
    expect(size).toBeGreaterThan(before * 0.97);
  }
});

test("the theme and the terminal move while the page keeps taking clicks", async ({
  page,
}) => {
  const background = () =>
    parseInt(
      getComputedStyle(document.querySelector(".app")!).backgroundColor.match(
        /[\d.]+/,
      )![0],
    );
  const from = await page.evaluate(background);
  const blending = await record(page, background, async () => {
    const theme = page.locator(".rail").getByLabel("Toggle theme");
    await theme.click();
    // The first click still blends when this one arrives.
    await page.locator("footer .term-trigger").click();
  });
  expect(between(blending, from, blending.at(-1)!).length).toBeGreaterThan(1);
  await expect(page.locator(".terminal")).toBeVisible();
  await page.getByLabel("Terminal position").click();
  await page.locator(".dock-menu").getByText("Right").click();
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .some((a) =>
        (a.effect as KeyframeEffect).pseudoElement?.includes("(terminal)"),
      ),
  );
  const box = (await page.locator("footer .term-trigger").boundingBox())!;
  await page.mouse.click(box.x + 20, box.y + 9);
  await expect(page.locator(".terminal")).toHaveCount(0);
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

// Moves the slider with the keyboard, which also goes one step at a time.
async function chooseSpeed(page: Page, key: string, name: string) {
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Animation speed" });
  await slider.press(key);
  await expect(slider).toHaveAttribute("aria-valuetext", name);
  await page.keyboard.press("Escape");
  await settled(page);
}

test("the animation speed applies to every kind of movement and is kept", async ({
  page,
}) => {
  // The longest animation that starts with each change, in milliseconds.
  async function lengths() {
    const longest = (action: () => Promise<unknown>) =>
      record(
        page,
        () =>
          Math.max(
            0,
            ...document
              .getAnimations()
              .map((a) => a.effect!.getComputedTiming())
              // The text cursor blinks and spinners turn at any speed.
              .filter((timing) => timing.iterations !== Infinity)
              .map((timing) => Number(timing.duration)),
          ),
        action as () => Promise<void>,
      ).then((readings) => Math.max(...readings.map(Number)));
    const press = (key: string) => () => page.keyboard.press(key);
    return {
      sidebar: await longest(press("Control+b")),
      reopened: await longest(press("Control+b")),
      dialog: await longest(press("Control+,")),
      closed: await longest(press("Escape")),
      theme: await longest(() =>
        page.locator(".rail").getByLabel("Toggle theme").click(),
      ),
      rail: await longest(() => page.locator(".rail-size").dblclick()),
      file: await longest(() =>
        page.locator(".file-name", { hasText: "main.c" }).click(),
      ),
      back: await longest(() =>
        page.locator(".file-name", { hasText: "signals.ccnb" }).click(),
      ),
    };
  }
  const normal = await lengths();
  expect(Math.max(...Object.values(normal))).toBe(170);
  expect(Math.min(...Object.values(normal))).toBe(120);

  await chooseSpeed(page, "ArrowLeft", "Slow");
  expect(await lengths()).toEqual(
    Object.fromEntries(
      Object.entries(normal).map(([name, time]) => [name, time * 3]),
    ),
  );

  await chooseSpeed(page, "End", "Instant");
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(page.locator(".plot canvas")).toBeVisible();
  expect(Math.max(...Object.values(await lengths()))).toBe(0);
});

test("changing the speed turns the sample switch on and off at that speed", async ({
  page,
}) => {
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await settled(page);
  const knob = () =>
    document.querySelector(".motion-sample > i")!.getBoundingClientRect().left;
  const off = await page.evaluate(knob);
  const slider = page.getByRole("slider", { name: "Animation speed" });

  const slow = await record(page, knob, () => slider.press("Home"));
  const on = Math.max(...slow.map(Number));
  expect(on).toBeGreaterThan(off + 10);
  expect(slow.at(-1)).toBe(off);
  // Seen on the way even by a busy computer that draws few frames.
  expect(between(slow, off, on).length).toBeGreaterThan(4);

  const instant = await record(page, knob, () => slider.press("End"));
  expect(new Set(instant)).toEqual(new Set([off, on]));
  expect(instant.at(-1)).toBe(off);
});

test("a theme blend cut short by Instant does not switch off transitions", async ({
  page,
}) => {
  await chooseSpeed(page, "Home", "Very slow");
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await settled(page);
  // The first theme is still blending when the other two changes arrive.
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-settling");
  await page.getByRole("slider", { name: "Animation speed" }).press("End");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).not.toHaveAttribute("data-settling");
});

test("a tab outside the bar scrolls into view at the chosen speed", async ({
  page,
}) => {
  await page.locator('input[type="file"]').setInputFiles(
    Array.from({ length: 24 }, (_, i) => ({
      name: `file${i}.c`,
      mimeType: "text/plain",
      buffer: Buffer.from("int x;"),
    })),
  );
  await expect(page.locator(".tab")).toHaveCount(26);
  await settled(page);
  // Reads how far the first tab is, whichever element scrolls.
  const place = () =>
    Math.round(document.querySelector(".tab")!.getBoundingClientRect().left);
  const show = (name: string) => () =>
    page.locator(".file-name", { hasText: name }).first().click();
  // Scrolling is not an animation that settled() can see.
  const still = async () => {
    let last: number;
    do {
      last = await page.evaluate(place);
      await page.waitForTimeout(100);
    } while (last !== (await page.evaluate(place)));
    return last;
  };
  const end = await still();
  const moving = await record(page, place, async () => {
    await show("signals.ccnb")();
    await still();
  });
  const start = await still();
  expect(start).toBeGreaterThan(end);
  expect(between(moving, start, end).length).toBeGreaterThan(1);

  await chooseSpeed(page, "End", "Instant");
  const jump = await record(page, place, async () => {
    await show("file23.c")();
    await still();
  });
  const landed = await still();
  expect(landed).toBeLessThan(start);
  expect(between(jump, start, landed)).toEqual([]);
});

test("the speed slider steps aside for a system that asks for reduced motion", async ({
  page,
}) => {
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Animation speed" });
  await expect(slider).toBeEnabled();
  await expect(slider).toHaveAttribute("aria-valuetext", "Normal");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(slider).toBeDisabled();
  await expect(slider).toHaveAttribute("aria-valuetext", "Instant");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(slider).toHaveAttribute("aria-valuetext", "Normal");
});

test("the progress message returns without its closing copy", async ({
  page,
}) => {
  await page
    .locator(".tab")
    .filter({ hasText: "main.c" })
    .locator("button")
    .first()
    .click();
  await page.locator(".cm-content").fill("int main(void) { return 3 }");
  // Closing slowly makes the next run certain to start before it ends.
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (this.matches(".progress.leaving") && typeof options === "object")
        options = { ...options, duration: 60_000 };
      return animate.call(this, frames, options);
    };
  });
  await page.keyboard.press("F8");
  await expect(page.locator(".progress.leaving")).toHaveCount(1);
  await page.locator(".cm-content").fill("int main(void) { for (;;) {} }");
  await page.keyboard.press("F8");
  await expect(page.locator(".progress")).toHaveText("Running");
});

test("Settings changes height evenly, also for a tab that has to scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press("Control+,");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const heightOf = () =>
    dialog.evaluate((node: HTMLElement) => node.offsetHeight);

  // Switches tabs, and reads how much of the way is done at fixed moments.
  const progress = async (tab: string) => {
    await settled(page);
    const start = await heightOf();
    const button = dialog.getByRole("button", { name: tab, exact: true });
    const heights = await button.evaluate((node: HTMLElement) => {
      node.click();
      return new Promise<number[]>((done) =>
        requestAnimationFrame(() => {
          const moving = document
            .getAnimations()
            .filter((a) => a.effect?.getTiming().iterations !== Infinity);
          for (const a of moving) a.pause();
          const heights = [0.1, 0.2, 0.3, 0.5].map((part) => {
            for (const a of moving)
              a.currentTime = part * Number(a.effect!.getTiming().duration);
            return node.closest("dialog")!.offsetHeight;
          });
          for (const a of moving) a.play();
          done(heights);
        }),
      );
    });
    await settled(page);
    const end = await heightOf();
    expect(Math.abs(end - start)).toBeGreaterThan(30);
    return heights.map((height) => (height - start) / (end - start));
  };

  const usual = await progress("Terminal");
  expect(usual[0]).toBeLessThan(0.6);
  for (const tab of ["Theme", "Terminal"]) {
    const steps = await progress(tab);
    steps.forEach((step, i) =>
      expect(Math.abs(step - usual[i])).toBeLessThan(0.03),
    );
  }

  // Theme is taller than the window, so this covers a dialog that scrolls.
  await dialog.getByRole("button", { name: "Theme", exact: true }).click();
  await settled(page);
  expect(
    await dialog.evaluate((node) => node.scrollHeight > node.clientHeight),
  ).toBe(true);
});

test("switching Settings tabs quickly ends at the right height", async ({
  page,
}) => {
  await page.keyboard.press("Control+,");
  const dialog = page.getByRole("dialog");
  const tab = (name: string) =>
    dialog.getByRole("button", { name, exact: true });
  await tab("Terminal").click();
  await settled(page);
  const height = await dialog.evaluate(
    (node: HTMLElement) => node.offsetHeight,
  );
  // The second click comes while the dialog is still growing.
  const target = await tab("Theme").evaluate(async (theme: HTMLElement) => {
    const dialog = theme.closest("dialog")!;
    const before = dialog.offsetHeight;
    theme.click();
    while (dialog.offsetHeight === before)
      await new Promise(requestAnimationFrame);
    const back = [...dialog.querySelectorAll("button")].find(
      (button) => button.textContent === "Terminal",
    )!;
    back.click();
    await new Promise(requestAnimationFrame);
    const resizing = dialog
      .getAnimations()
      .filter((animation) => animation.id === "resize");
    return resizing.map((animation) =>
      parseFloat(
        String((animation.effect as KeyframeEffect).getKeyframes()[1].height),
      ),
    );
  });
  expect(target).toEqual([height]);
});
