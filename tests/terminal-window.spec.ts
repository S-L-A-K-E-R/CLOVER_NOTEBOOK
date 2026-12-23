import { test, expect, type Page } from "@playwright/test";

const asks = `#include <stdio.h>
int main(void) {
  int n;
  printf("How many? ");
  while (scanf("%d", &n) == 1) printf("twice %d\\n", 2 * n);
  puts("bye");
}`;

async function openFile(page: Page, source: string) {
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "window.c",
      mimeType: "text/plain",
      buffer: Buffer.from(source),
    });
  await expect(page.locator(".tab.current")).toContainText("window.c");
}
async function detach(page: Page) {
  if (!(await page.locator(".terminal").count()))
    await page.getByLabel("Toggle terminal").click();
  await page.getByLabel("Terminal position").click();
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "New window" }).click();
  const popup = await opened;
  await expect(popup.locator(".terminal")).toBeVisible();
  await expect(page.locator(".terminal")).toHaveCount(0);
  return popup;
}
test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".app")).toBeVisible();
});

test("a run continues in the terminal's own window and back", async ({
  page,
}) => {
  await openFile(page, asks);
  await page.keyboard.press("F8");
  await page.getByLabel("Program input").fill("12");
  const popup = await detach(page);
  await expect(popup).toHaveTitle(/^Terminal/);
  await expect(popup.locator(".console")).toContainText("How many?");
  // The line being typed moves along.
  const input = popup.getByLabel("Program input");
  await expect(input).toHaveValue("12");
  await input.press("Enter");
  await expect(popup.locator(".console")).toContainText("twice 24");

  await popup.close();
  await expect(page.locator(".console")).toContainText("twice 24");
  await page.getByLabel("Program input").press("Control+d");
  await expect(page.locator(".console")).toContainText("bye");
});

test("the terminal window has its own shortcuts, tools and messages", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openFile(page, asks);
  const popup = await detach(page);
  await popup.keyboard.press("F8");
  await expect(popup.getByLabel("Program input")).toBeFocused();
  await popup.keyboard.press("Shift+F8");
  await expect(popup.getByLabel("Program input")).toHaveCount(0);
  // Keys for the main window do nothing here.
  await popup.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await popup.getByLabel("Copy terminal").click();
  await expect(popup.locator(".toast")).toContainText("Terminal copied");
  expect(await popup.evaluate(() => navigator.clipboard.readText())).toContain(
    "How many?",
  );
  await popup.getByLabel("Clear terminal").click();
  await expect(popup.locator(".console")).toContainText("Ready");

  const closed = popup.waitForEvent("close");
  // The click closes its own window, sometimes before Playwright is done with
  // it. What counts is that the window closes.
  await popup
    .getByLabel("Return to main window")
    .click()
    .catch(() => {});
  await closed;
  await expect(page.locator(".console")).toContainText("Ready");
});

test("the terminal window follows the theme and the zoom", async ({ page }) => {
  const popup = await detach(page);
  const look = (target: Page) =>
    target.evaluate(() => {
      const { fontFamily, color } = getComputedStyle(document.body);
      const { scheme, theme } = document.documentElement.dataset;
      const zoom = document.documentElement.style.getPropertyValue("--zoom");
      return { fontFamily, color, scheme, theme, zoom };
    });
  const before = await look(popup);
  expect(before).toEqual(await look(page));
  await page
    .getByLabel(/^Switch to|theme/i)
    .first()
    .click();
  await popup.keyboard.press("Alt+Shift+Equal");
  await expect
    .poll(async () => (await look(popup)).scheme)
    .not.toBe(before.scheme);
  await expect.poll(async () => (await look(popup)).zoom).not.toBe(before.zoom);
  // Both windows fade to the new colors, so read both each time.
  await expect(async () => {
    expect((await look(popup)).color).toBe((await look(page)).color);
  }).toPass();
});

test("charts fit and expand inside the terminal window", async ({ page }) => {
  await openFile(
    page,
    '#include <plot.h>\nint main(void){for(int i=0;i<20;i++)plot("squares",i,i*i);}',
  );
  const popup = await detach(page);
  await popup.keyboard.press("F8");
  const chart = popup.getByRole("img");
  await expect(chart).toBeVisible();
  await expect
    .poll(() =>
      chart.evaluate((c: HTMLCanvasElement) =>
        Math.abs(c.width / devicePixelRatio - c.clientWidth),
      ),
    )
    .toBeLessThan(2);
  // The page makes the file, so the download belongs to it.
  const saved = page.waitForEvent("download");
  await popup.getByLabel("Download plot as PNG").click();
  expect((await saved).suggestedFilename()).toBe("plot.png");
  await popup.getByLabel("Expand plot").click();
  await expect(popup.getByRole("dialog")).toBeVisible();
  await popup.getByLabel("Close", { exact: true }).click();
  await expect(popup.getByRole("dialog")).toHaveCount(0);
  await expect(popup.locator(".leaving")).toHaveCount(0);
  await expect(page.locator(".leaving")).toHaveCount(0);
});

test("a problem chosen in the terminal window opens in the editor", async ({
  page,
}) => {
  await openFile(page, "int main(void) {\n  return nothing;\n}");
  const popup = await detach(page);
  await popup.keyboard.press("F8");
  await popup.getByRole("button", { name: /nothing/ }).click();
  await expect(page.locator("footer")).toContainText("Ln 2");
  await expect(popup.locator(".terminal")).toBeVisible();
});

test("reloading either window leaves one terminal", async ({ page }) => {
  let popup = await detach(page);
  let closed = popup.waitForEvent("close");
  await popup.evaluate(() => location.reload()).catch(() => {});
  await closed;
  await expect(page.locator(".terminal")).toBeVisible();

  popup = await detach(page);
  closed = popup.waitForEvent("close");
  await page.reload();
  await closed;
  await expect(page.locator(".app")).toBeVisible();
});

test("a blocked window leaves the terminal in place", async ({ page }) => {
  await page.evaluate(() => {
    window.open = () => null;
  });
  await page.getByLabel("Toggle terminal").click();
  await page.getByLabel("Terminal position").click();
  await page.getByRole("button", { name: "New window" }).click();
  await expect(page.locator(".toast")).toContainText("Allow pop-ups");
  await expect(page.locator(".terminal")).toBeVisible();
});

// Stands in for the browser's own windows on top, which the browser of these
// tests does not have. Like it, refuses a click made in another window.
async function offerWindowsOnTop(page: Page) {
  await page.addInitScript(() => {
    let clicked = false;
    addEventListener("click", () => (clicked = true), true);
    Object.defineProperty(window, "documentPictureInPicture", {
      value: {
        async requestWindow() {
          if (!clicked) throw new DOMException("", "NotAllowedError");
          clicked = false;
          return window.open("", "_blank", "popup");
        },
      },
    });
    // The click that opened the first window must not count for the pin.
    const open = window.open;
    window.open = (...args) => {
      clicked = false;
      return open.apply(window, args);
    };
  });
  await page.reload();
  await expect(page.locator(".app")).toBeVisible();
}

test("the pin keeps the terminal window on top and lets it go again", async ({
  page,
}) => {
  await offerWindowsOnTop(page);
  await openFile(page, asks);
  const first = await detach(page);
  await first.keyboard.press("F8");
  await first.getByLabel("Program input").fill("12");
  await first.getByLabel("Keep on top").click();

  // The browser wants a click in the main window. Nothing is lost until then.
  await expect(first.locator(".toast")).toContainText("Confirm in the main");
  await expect(first.locator(".terminal")).toBeVisible();
  let opened = page.waitForEvent("popup");
  let closed = first.waitForEvent("close");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Keep on top" })
    .click();
  const pinned = await opened;
  await closed;
  const pin = pinned.getByLabel("Keep on top");
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await expect(pinned.getByLabel("Program input")).toHaveValue("12");
  await expect(page.locator(".terminal")).toHaveCount(0);

  opened = page.waitForEvent("popup");
  closed = pinned.waitForEvent("close");
  await pin.click().catch(() => {});
  const last = await opened;
  await closed;
  await expect(last.getByLabel("Keep on top")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(last.getByLabel("Program input")).toHaveValue("12");
  await last.close();
  await expect(page.locator(".terminal")).toBeVisible();
});

test("the terminal opens on top straight from its menu", async ({ page }) => {
  await offerWindowsOnTop(page);
  await page.getByLabel("Toggle terminal").click();
  await page.getByLabel("Terminal position").click();
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Window on top" }).click();
  const pinned = await opened;
  await expect(pinned.getByLabel("Keep on top")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a browser without windows on top says so", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "documentPictureInPicture", {
      value: undefined,
    });
  });
  await page.reload();
  const popup = await detach(page);
  const pin = popup.getByLabel("Keep on top");
  await expect(pin).toBeDisabled();
  await expect(pin).toHaveAttribute("title", /cannot keep a window on top/);
});
