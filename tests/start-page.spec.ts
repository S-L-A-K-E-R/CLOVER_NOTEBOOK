import { expect, test, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const start = (page: Page) => page.locator(".start-page");
const section = (page: Page, name: string) =>
  start(page).getByRole("region", { name });

async function closeAllTabs(page: Page) {
  const close = page.locator(".tab").getByRole("button", { name: /^Close / });
  await expect(close.first()).toBeVisible();
  while (await close.count()) await close.first().click();
  await expect(start(page)).toBeVisible();
}

test("a first visit opens no file and lists the examples in the Explorer", async ({
  page,
}) => {
  await page.goto("./");
  await expect(start(page)).toBeVisible();
  await expect(page.locator(".tab")).toHaveCount(0);
  await expect(page.locator(".file-name")).toHaveText([
    /main\.c$/,
    /signals\.ccnb$/,
    /utils\.h$/,
  ]);
});

test("files left open are open again on the next visit", async ({ page }) => {
  await openExamples(page);
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect(page.locator(".tab.current")).toContainText("signals.ccnb");
});

test("recent files reopen from the start page and survive a reload", async ({
  page,
}) => {
  await openExamples(page);
  await page.locator(".tab button").filter({ hasText: "main.c" }).click();
  await closeAllTabs(page);
  const recent = section(page, "Recent files").getByRole("button");
  await expect(recent).toHaveText([/main\.c/, /signals\.ccnb/]);

  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await expect(recent).toHaveCount(2);
  await recent.first().click();
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await expect(start(page)).toHaveCount(0);
});

test("the start page creates files and opens guides, news and credits", async ({
  page,
}) => {
  await page.goto("./");
  await expect(start(page)).toBeVisible();
  await expect(
    start(page).getByRole("img", { name: "CLOVER NOTEBOOK" }),
  ).toBeVisible();

  await section(page, "Get started")
    .getByRole("button", { name: /Run a program/ })
    .click();
  const guide = page.getByRole("dialog", { name: "Run a program" });
  await expect(guide.getByRole("listitem")).toHaveCount(4);
  await guide.getByRole("button", { name: /^Next: / }).click();
  const next = page.getByRole("dialog", { name: "Work in a notebook" });
  await next.getByRole("button", { name: "New notebook" }).click();
  await expect(page.getByLabel("File name")).toHaveValue("untitled.ccnb");
  await page.keyboard.press("Escape");

  await section(page, "What’s new")
    .getByRole("button", { name: "All updates" })
    .click();
  const news = page.getByRole("dialog", { name: "What’s new" });
  expect(await news.getByRole("article").count()).toBeGreaterThan(3);
  await page.keyboard.press("Escape");

  await start(page).getByRole("button", { name: "About and credits" }).click();
  await expect(
    page.getByRole("dialog").getByRole("link", { name: "License" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await start(page).getByRole("button", { name: "New C file" }).click();
  await expect(page.getByLabel("File name")).toBeVisible();
});

test("See more opens the article of an update, and pictures load only then", async ({
  page,
}) => {
  const pictures: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".webp")) pictures.push(request.url());
  });
  await page.goto("./");
  await expect(start(page)).toBeVisible();
  const cards = section(page, "What’s new").getByRole("article");
  await expect(cards).toHaveCount(3);
  await expect(cards.locator(".news-banner")).toHaveCount(3);
  const title = await cards.last().getByRole("heading").innerText();
  expect(pictures).toEqual([]);

  await cards.last().getByRole("button", { name: "See more" }).click();
  const news = page.getByRole("dialog", { name: "What’s new" });
  const article = (name: string) =>
    news.getByRole("article", { name, exact: true });
  await expect(article(title).getByRole("heading")).toBeInViewport();
  await expect(article(title).locator(".news-banner")).toBeInViewport({
    ratio: 1,
  });
  await expect(article(title).getByRole("listitem").first()).toBeVisible();

  await news
    .getByRole("navigation", { name: "Updates" })
    .getByRole("button", { name: "Folders in the Explorer" })
    .click();
  const folders = article("Folders in the Explorer");
  await expect(folders.getByRole("heading")).toBeInViewport();
  const picture = folders.getByRole("img");
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1200);
  // The title of the window stays in reach while its articles scroll.
  await news.getByRole("button", { name: "Close" }).click();
  await expect(news).toBeHidden();
});

test("the start page buttons share one shape and the new ones share a color", async ({
  page,
}) => {
  await page.goto("./");
  await expect(start(page)).toBeVisible();
  // The buttons fade into the colors of the theme when Clover starts.
  const colored = start(page).locator(".start-actions button").first();
  await expect(colored).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await start(page).evaluate((node) =>
    Promise.all(
      node.getAnimations({ subtree: true }).map((motion) => motion.finished),
    ),
  );
  const looks = await start(page)
    .locator(".start-actions button")
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const { backgroundColor, borderRadius, clipPath } =
          getComputedStyle(button);
        return {
          name: button.textContent?.trim(),
          color: backgroundColor,
          shape: `${borderRadius} ${clipPath} ${button.clientHeight}`,
        };
      }),
    );
  expect(looks.map((look) => look.name)).toEqual([
    "New C file",
    "New C++ file",
    "New notebook",
    "Open files",
    "Open repository",
  ]);
  expect(new Set(looks.map((look) => look.shape)).size).toBe(1);
  const [file, , notebook, files, repository] = looks.map((look) => look.color);
  expect(notebook).toBe(file);
  expect(repository).toBe(files);
  expect(files).not.toBe(file);
});

test("the two tutorials are blue, and guides keep the accent", async ({
  page,
}) => {
  await page.goto("./");
  await expect(start(page)).toBeVisible();
  const root = (name: string) =>
    page.evaluate((name) => {
      const sample = document.body.appendChild(document.createElement("i"));
      sample.style.color = `var(${name})`;
      const { color } = getComputedStyle(sample);
      sample.remove();
      return color;
    }, name);
  const blue = await root("--tutorial");
  const accent = await root("--accent");
  expect(blue).not.toBe(accent);

  const entries = section(page, "Get started").getByRole("listitem");
  await expect(entries).toHaveCount(9);
  for (const entry of await entries.all()) {
    const isTutorial = (await entry.innerText()).includes("tutorial");
    await expect(entry.locator("svg")).toHaveCSS(
      "color",
      isTutorial ? blue : accent,
    );
  }
  const tutorials = entries.filter({ hasText: "tutorial" });
  await expect(tutorials.locator("span")).toHaveText([
    "Source file tutorial",
    "Notebook tutorial",
  ]);
  for (const name of await tutorials.locator("span").all())
    await expect(name).toHaveCSS("color", blue);

  await entries.filter({ hasText: "Run a program" }).click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "New C file" }),
  ).toHaveCSS("background-color", await root("--solid"));
});

test("the start page fits small windows and scrolls to both ends", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("./");
  await expect(start(page)).toBeVisible();
  expect(
    await start(page).evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0);
  await expect(
    start(page).getByRole("img", { name: "CLOVER NOTEBOOK" }),
  ).toBeInViewport({ ratio: 1 });
  const about = start(page).getByRole("button", { name: "About and credits" });
  await about.scrollIntoViewIfNeeded();
  await expect(about).toBeInViewport({ ratio: 1 });
});

// Redrawing the waves takes much longer than a frame, so a sliding panel may
// move them but never change their size.
test("panels that open beside the start page do not resize its waves", async ({
  page,
}) => {
  await page.goto("./");
  await expect(start(page)).toBeVisible();
  const sizes = () =>
    start(page)
      .locator(".start-waves")
      .evaluateAll((halves) =>
        halves.map((half) => {
          const { width, height } = getComputedStyle(half, "::before");
          return [width, height];
        }),
      );
  const before = await sizes();
  expect(before).toHaveLength(2);
  for (const [width] of before) {
    expect(parseFloat(width)).toBeGreaterThan(400);
    // A fraction of a pixel also makes the browser draw them again.
    expect(parseFloat(width) % 1).toBe(0);
  }

  const sidebar = page.locator(".sidebar:not(.leaving)");
  const open = await sidebar.count();
  await page.keyboard.press("Control+b");
  await expect(sidebar).toHaveCount(open ? 0 : 1);
  expect(await sizes()).toEqual(before);

  await page.keyboard.press("Control+`");
  await expect(page.locator(".terminal:not(.leaving)")).toBeVisible();
  expect(await sizes()).toEqual(before);
});
