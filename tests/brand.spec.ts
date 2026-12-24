import { expect, test, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const logo = (page: Page) =>
  page.locator(".top").getByRole("img", { name: "CLOVER NOTEBOOK" });

test("the logo follows light and dark but not the accent", async ({ page }) => {
  await openExamples(page);
  const hearts = logo(page).locator(".brand-hearts");
  await expect(hearts).toHaveCSS("fill", "rgb(10, 226, 162)");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Theme" }).click();
  await dialog.getByRole("button", { name: "Pink accent" }).click();
  await expect(hearts).toHaveCSS("fill", "rgb(10, 226, 162)");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(hearts).toHaveCSS("fill", "rgb(0, 131, 93)");
});

test("C files and notebooks carry icons of the same size", async ({ page }) => {
  await openExamples(page);
  const row = (name: string) => page.locator(".file-name", { hasText: name });
  const icon = (name: string) => row(name).locator(".file-mark svg");
  await expect(icon("signals.ccnb").locator(".brand-hearts")).toBeVisible();
  await expect(icon("main.c")).toBeVisible();
  await expect(icon("main.c").locator(".brand-hearts")).toHaveCount(0);

  const layout = (name: string) =>
    row(name).evaluate((el) => {
      const { x, width, height } = el
        .querySelector("svg")!
        .getBoundingClientRect();
      const text = el.querySelector("span:last-child")!;
      return { x, width, height, text: text.getBoundingClientRect().x };
    });
  const normal = await layout("main.c");
  expect(await layout("signals.ccnb")).toEqual(normal);

  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Compact view" }).click();
  await expect
    .poll(async () => (await layout("main.c")).height)
    .toBeLessThan(normal.height);
  expect(await layout("signals.ccnb")).toEqual(await layout("main.c"));
});

test("the logo says NOTEBOOK only while a notebook is open", async ({
  page,
}) => {
  await openExamples(page);
  const bar = page.locator(".top");
  const word = bar.locator(".brand-extension");
  const clover = bar.getByRole("img", { name: "CLOVER", exact: true });
  const width = () => word.evaluate((el) => el.getBoundingClientRect().width);
  await expect(logo(page)).toBeVisible();
  await expect.poll(width).toBeGreaterThan(90);

  await page.locator(".file-name", { hasText: "main.c" }).click();
  await expect(clover).toBeVisible();
  await expect.poll(width).toBe(0);

  await page.locator(".file-name", { hasText: "signals.ccnb" }).click();
  await expect(logo(page)).toBeVisible();
  await expect.poll(width).toBeGreaterThan(90);

  // Without any open file, the start page shows.
  for (const name of ["signals.ccnb", "main.c"]) {
    const close = page.getByRole("button", { name: `Close ${name}` });
    if (await close.count()) await close.click();
  }
  await expect(page.locator(".start-page")).toBeVisible();
  await expect(clover).toBeVisible();
  await expect.poll(width).toBe(0);
});

test("the logo fits beside the other controls at every width", async ({
  page,
}) => {
  await openExamples(page);
  const icon = logo(page).locator(".brand-mark");
  for (const width of [360, 470, 560, 690, 810, 920, 1110, 1310, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(icon).toBeInViewport({ ratio: 1 });
    const overlaps = await page.locator(".top").evaluate((bar) => {
      const boxes = [...bar.children]
        .filter((el) => !el.matches(".fill") && el.getClientRects().length)
        .map((el) => el.getBoundingClientRect())
        .sort((a, b) => a.left - b.left);
      return (
        boxes.some((box, i) => i > 0 && box.left < boxes[i - 1].right - 1) ||
        boxes.at(-1)!.right > innerWidth
      );
    });
    expect(overlaps, `${width}px`).toBe(false);
  }
});

test("About shows the title and credits", async ({ page }) => {
  await openExamples(page);
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("menuitem", { name: "About Clover Notebook" }).click();
  const about = page.getByRole("dialog", { name: "About Clover Notebook" });
  await expect(
    about.getByRole("img", { name: "CLOVER NOTEBOOK" }),
  ).toBeVisible();
  await expect(about.getByText(/^Version \d+\.\d+\.\d+ /)).toBeVisible();
  await expect(
    about.getByRole("link", { name: "Simon Céleste VANDAMME (S-L-A-K-E-R)" }),
  ).toHaveAttribute("href", "https://github.com/S-L-A-K-E-R");
  await expect(
    about.getByRole("link", { name: "clover-notebook.net" }),
  ).toHaveAttribute("href", "https://clover-notebook.net/");
  await page.setViewportSize({ width: 390, height: 700 });
  await expect
    .poll(() => about.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBe(0);
});

test("Help opens the website in a new tab", async ({ page, context }) => {
  await context.route("https://clover-notebook.net/", (route) =>
    route.fulfill({ contentType: "text/html", body: "Clover Notebook" }),
  );
  await page.goto("./");
  await page.getByRole("button", { name: "Help", exact: true }).click();
  const opened = context.waitForEvent("page");
  await page.getByRole("menuitem", { name: "Clover Notebook website" }).click();
  await expect(await opened).toHaveURL("https://clover-notebook.net/");
});

test("filled buttons cut all four corners by the same small amount", async ({
  page,
}) => {
  await openExamples(page);
  await page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("button", { name: "GitHub", exact: true })
    .click();
  const signIn = page.getByRole("button", { name: "Sign in with GitHub" });
  for (const button of [page.locator(".run"), signIn]) {
    await expect(button).toBeVisible();
    // Whether each corner of the button reacts to the pointer, a little inside
    // the cut and a little outside it.
    const corners = await button.evaluate((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      const hits = (inset: number) =>
        [
          [left + inset, top + inset],
          [right - inset, top + inset],
          [left + inset, bottom - inset],
          [right - inset, bottom - inset],
        ].map(([x, y]) => el.contains(document.elementFromPoint(x, y)));
      return { cut: hits(1), filled: hits(3) };
    });
    expect(corners).toEqual({
      cut: [false, false, false, false],
      filled: [true, true, true, true],
    });
  }
});
