import { test, expect, type Page } from "@playwright/test";

const screen = "#loading";
const art = "#loading canvas";

/** Holds back the app's script until the returned function is called. */
async function slowApp(page: Page) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/assets\/index-.*\.js/, async (route) => {
    await released;
    await route.continue();
  });
  return release;
}

/** How many pixels of the art differ from its background. */
const drawn = (page: Page) =>
  page.evaluate((selector) => {
    const canvas = document.querySelector<HTMLCanvasElement>(selector)!;
    const { data } = canvas
      .getContext("2d")!
      .getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 4; i < data.length; i += 4)
      if (Math.abs(data[i + 1] - data[1]) > 40) count++;
    return count;
  }, art);

test("a slow start shows the art until the app is there", async ({ page }) => {
  const release = await slowApp(page);
  await page.goto("./", { waitUntil: "commit" });
  await expect(page.getByAltText("Loading CLOVER NOTEBOOK")).toBeVisible();
  await expect(page.locator(art)).toHaveCount(2);
  await expect(page.getByRole("status")).toHaveText("Loading");
  await expect.poll(() => drawn(page)).toBeGreaterThan(1000);
  release();
  await expect(page.locator(".app")).toBeVisible();
  await expect(page.locator(screen)).toHaveCount(0);
});

test("a fast start never shows the art", async ({ page }) => {
  await page.addInitScript(() => {
    // The clock stands still for the wait of one second.
    const { setTimeout } = window;
    window.setTimeout = ((run: () => void, wait = 0, ...rest: unknown[]) =>
      wait === 1000
        ? 0
        : setTimeout(run, wait, ...rest)) as typeof window.setTimeout;
  });
  await page.goto("./");
  await expect(page.locator(".app")).toBeVisible();
  await expect(page.locator(screen)).toHaveCount(0);
});

test("the preview shows one scene after another without the app", async ({
  page,
}) => {
  await page.goto("./?loading=vines");
  await expect(page.locator(screen)).toHaveAttribute("data-scene", "vines");
  await expect.poll(() => drawn(page)).toBeGreaterThan(1000);
  await page.getByRole("button", { name: "Next animation" }).click();
  await expect(page.locator(screen)).not.toHaveAttribute("data-scene", "vines");
  await expect(page.locator(".app")).toHaveCount(0);
  await page.getByRole("link", { name: "Open Clover" }).click();
  await expect(page.locator(".app")).toBeVisible();
});

test("reduced motion gets a still picture", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./?loading=clover3d");
  await expect.poll(() => drawn(page)).toBeGreaterThan(1000);
  const before = await page.locator(art).first().screenshot();
  await page.waitForTimeout(400);
  expect(await page.locator(art).first().screenshot()).toEqual(before);
});

test("the loading screen uses the theme of the last visit", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator(".app")).toBeVisible();
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "light");
  await page.goto("./?loading");
  await expect(page.locator(screen)).toHaveCSS(
    "background-color",
    "rgb(252, 253, 254)",
  );
});

test("a first visit loads as light or dark as the computer", async ({
  page,
}) => {
  await page.goto("./?loading");
  await expect(page.locator(screen)).toHaveCSS(
    "background-color",
    "rgb(34, 34, 34)",
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(page.locator(screen)).toHaveCSS(
    "background-color",
    "rgb(252, 253, 254)",
  );
});
