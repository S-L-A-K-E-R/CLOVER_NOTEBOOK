import { expect, test, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const invite = (page: Page) =>
  page.getByRole("complementary", { name: "Welcome to Clover Notebook" });
// The name of its window is the title of the current stop.
const stop = (page: Page, title: string) =>
  page.getByRole("dialog", { name: title });
const tour = (page: Page) => page.locator("dialog.tour");
const next = (page: Page) =>
  tour(page).getByRole("button", { name: "Next", exact: true });

const stops = [
  "Your files",
  "Start something new",
  "Run your code",
  "See what happens",
  "Add libraries",
  "Work with GitHub",
  "Your work is saved",
  "Find anything",
  "Make it yours",
  "You’re ready",
];

/** Waits until the card stands still, then tells what it covers and shows. */
async function layout(page: Page) {
  const read = () =>
    page.evaluate(() => {
      const box = (node: Element) => {
        const { left, top, right, bottom } = node.getBoundingClientRect();
        return { left, top, right, bottom };
      };
      return {
        card: box(document.querySelector(".tour-card")!),
        shown: [...document.querySelectorAll(".tour-ring")].map(box),
        page: { width: innerWidth, height: innerHeight },
      };
    });
  let last = await read();
  await expect
    .poll(async () => {
      const before = JSON.stringify(last);
      await page.waitForTimeout(120);
      last = await read();
      return JSON.stringify(last) === before;
    })
    .toBe(true);
  return last;
}

async function walk(page: Page) {
  for (const [i, title] of stops.entries()) {
    await expect(stop(page, title)).toBeVisible();
    await expect(tour(page)).toContainText(`${i + 1} of ${stops.length}`);
    const { card, shown, page: size } = await layout(page);
    expect(card.left, title).toBeGreaterThanOrEqual(0);
    expect(card.top, title).toBeGreaterThanOrEqual(0);
    expect(card.right, title).toBeLessThanOrEqual(size.width);
    expect(card.bottom, title).toBeLessThanOrEqual(size.height);
    if (title === "You’re ready") return expect(shown).toHaveLength(0);
    expect(shown.length, title).toBeGreaterThan(0);
    for (const ring of shown)
      expect(
        ring.right <= card.left ||
          ring.left >= card.right ||
          ring.bottom <= card.top ||
          ring.top >= card.bottom,
        `the card covers what “${title}” shows`,
      ).toBe(true);
    await next(page).click();
  }
}

test("a first visit offers the tour once, without getting in the way", async ({
  page,
}) => {
  await page.goto("./");
  await expect(invite(page)).toBeVisible();
  // It does not take the focus, and the page behind it works.
  await expect(page.locator("body")).toBeFocused();
  await page.locator(".file-name", { hasText: "main.c" }).click();
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await expect(invite(page)).toBeHidden();
  await page.getByRole("button", { name: "Close main.c" }).click();

  await invite(page).getByRole("button", { name: "No, thanks" }).click();
  await expect(invite(page)).toBeHidden();
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(page.locator(".start-page")).toBeVisible();
  await expect(invite(page)).toBeHidden();
});

test("the tour shows every part and leaves the window as it was", async ({
  page,
}) => {
  await page.goto("./");
  await invite(page).getByRole("button", { name: "Show me around" }).click();
  await expect(invite(page)).toBeHidden();
  await walk(page);
  await tour(page).getByRole("button", { name: "Start coding" }).click();
  await expect(tour(page)).toHaveCount(0);
  await expect(page.locator(".sidebar .side-title")).toContainText("Explorer");
  await expect(page.locator(".terminal")).toHaveCount(0);
  await expect(page.locator(".tab")).toHaveCount(0);
});

test("the tour opens the panels it explains and can be left at any time", async ({
  page,
}) => {
  await openExamples(page);
  await page.getByRole("button", { name: "History", exact: true }).click();
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("menuitem", { name: "Guided tour" }).click();
  await expect(page.locator(".sidebar .side-title")).toContainText("Explorer");
  await expect(next(page)).toBeFocused();
  // Also with the arrow keys, there and back.
  for (const title of stops.slice(1, 4)) {
    await page.keyboard.press("ArrowRight");
    await expect(stop(page, title)).toBeVisible();
  }
  await expect(page.locator(".terminal")).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(stop(page, "Run your code")).toBeVisible();
  await expect(page.locator(".terminal:not(.leaving)")).toHaveCount(0);
  // Keys of the workbench wait.
  await page.keyboard.press("F8");
  await expect(page.locator(".terminal:not(.leaving)")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
  await expect(page.locator(".sidebar .side-title")).toContainText("History");
});

test("the start page and Settings start the tour, which ends with a tutorial", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .getByRole("region", { name: "Get started" })
    .getByRole("button", { name: /Guided tour/ })
    .click();
  await expect(stop(page, "Your files")).toBeVisible();
  await tour(page).getByRole("button", { name: "End the tour" }).click();
  // Whoever has seen it is not asked anymore.
  await expect(invite(page)).toBeHidden();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Guided tour" })
    .click();
  for (const title of stops.slice(0, -1)) {
    await expect(stop(page, title)).toBeVisible();
    await next(page).click();
  }
  await tour(page)
    .getByRole("button", { name: "Source file tutorial" })
    .click();
  await expect(tour(page)).toHaveCount(0);
  await expect(page.locator(".tab.current")).toContainText("getting-started.c");
});

test("people who used Clover before the tour are not welcomed again", async ({
  page,
}) => {
  await openExamples(page);
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("clover-notebook-v1");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const change = request.result.transaction("workbench", "readwrite");
          const store = change.objectStore("workbench");
          const read = store.get("current");
          read.onsuccess = () => {
            const saved = read.result;
            delete saved.settings.welcomed;
            saved.workspace = { ...saved.workspace, tabs: [], active: "" };
            store.put(saved, "current");
          };
          change.oncomplete = () => resolve();
          change.onerror = () => reject(change.error);
        };
      }),
  );
  await page.reload();
  await expect(page.locator(".start-page")).toBeVisible();
  await expect(invite(page)).toBeHidden();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 780 } });
  test("every stop fits, and no panel covers the page", async ({ page }) => {
    await page.goto("./");
    const bar = await page.locator(".rail-body").boundingBox();
    const card = await invite(page).boundingBox();
    expect(card!.x).toBeGreaterThanOrEqual(bar!.x + bar!.width);
    await invite(page).getByRole("button", { name: "Show me around" }).click();
    await walk(page);
    await expect(page.locator(".sidebar")).toHaveCount(0);
  });
});

test("the tour fits languages written from right to left", async ({ page }) => {
  await page.goto("./?lang=ar");
  await page.locator(".tour-invite .primary").click();
  const { card, shown } = await layout(page);
  // The Explorer is on the right there, and the card on its left.
  expect(card.right).toBeLessThanOrEqual(
    Math.min(...shown.map((ring) => ring.left)),
  );
  await page.keyboard.press("ArrowLeft");
  await expect(tour(page)).toContainText("2");
  await expect(tour(page).getByRole("heading")).toHaveText("ابدأ شيئًا جديدًا");
});
