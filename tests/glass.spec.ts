import { expect, test, type Locator } from "@playwright/test";
import { openExamples } from "./examples";

const look = (surface: Locator) =>
  surface.evaluate((node) => {
    const { backgroundColor, backdropFilter } = getComputedStyle(node);
    // A translucent color ends in its opacity: "color(srgb 0.1 0.1 0.2 / 0.8)".
    const opacity = Number(/\/ ([\d.]+)\)$/.exec(backgroundColor)?.[1] ?? 1);
    return { opacity, blurred: backdropFilter.includes("blur") };
  });

test("menus are slightly see-through in dark and light themes", async ({
  page,
}) => {
  await openExamples(page);
  for (const scheme of ["dark", "light"]) {
    await expect(page.locator("html")).toHaveAttribute("data-scheme", scheme);
    await page.getByRole("button", { name: "File", exact: true }).click();
    const { opacity, blurred } = await look(page.getByRole("menu"));
    expect(blurred).toBe(true);
    expect(opacity).toBeGreaterThan(0.7);
    expect(opacity).toBeLessThan(0.9);
    await page.locator(".curtain").click({ position: { x: 5, y: 5 } });
    await page.getByRole("button", { name: "Toggle theme" }).click();
  }
});

test("menus are solid for people who ask for more contrast", async ({
  page,
}) => {
  await page.emulateMedia({ contrast: "more" });
  await openExamples(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  expect(await look(page.getByRole("menu"))).toEqual({
    opacity: 1,
    blurred: false,
  });
});

test("menus are solid for people who ask for less transparency", async ({
  page,
}) => {
  const browser = await page.context().newCDPSession(page);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  });
  await openExamples(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  expect(await look(page.getByRole("menu"))).toEqual({
    opacity: 1,
    blurred: false,
  });
});

test("the position menu of the terminal stays solid", async ({ page }) => {
  await openExamples(page);
  await page.locator(".term-trigger").click();
  await page.getByRole("button", { name: "Terminal position" }).click();
  const menu = page.locator(".dock-menu");
  await expect(menu).toBeVisible();
  // It cannot blur the code behind it, which would show through sharply.
  expect((await look(menu)).opacity).toBe(1);
});

test("the description beside a suggestion stays solid", async ({ page }) => {
  await openExamples(page);
  await page.locator(".cm-line").nth(3).click();
  await page.keyboard.press("Home");
  await page.keyboard.type("pl", { delay: 60 });
  await page.keyboard.press("Control+Space");
  const suggestions = page.locator(".cm-tooltip-autocomplete");
  const description = suggestions.locator(".cm-completionInfo");
  await expect(description).toBeVisible();
  expect((await look(suggestions)).blurred).toBe(true);
  // Its blur could not reach the page from inside the list, so code would show
  // through it.
  expect(await look(description)).toEqual({ opacity: 1, blurred: false });
});

test("liquid glass menus can be turned on and stay on", async ({ page }) => {
  await openExamples(page);
  const file = page.getByRole("button", { name: "File", exact: true });
  const menu = page.getByRole("menu");
  const filter = () =>
    menu.evaluate((node) => getComputedStyle(node).backdropFilter);
  await file.click();
  await expect(menu).not.toHaveAttribute("data-lens");
  expect(await filter()).not.toContain("url");
  await page.locator(".curtain").click({ position: { x: 5, y: 5 } });

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await page.getByRole("checkbox", { name: "Liquid glass menus" }).check();
  await page.keyboard.press("Escape");
  await file.click();
  await expect(menu).toHaveAttribute("data-lens", "backdrop");
  expect(await filter()).toContain("#liquid-lens");
  // The lens fits the menu, whatever its size.
  const { width, height } = await menu.evaluate((node: HTMLElement) => ({
    width: node.offsetWidth,
    height: node.offsetHeight,
  }));
  const image = page.locator("#liquid-lens feImage");
  await expect(image).toHaveAttribute("width", String(width));
  await expect(image).toHaveAttribute("height", String(height));
  await page.getByRole("menuitem", { name: "New file" }).click();
  await expect(menu).toHaveCount(0);

  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await file.click();
  await expect(menu).toHaveAttribute("data-lens", "backdrop");
});

test("liquid glass gives way to solid menus for more contrast", async ({
  page,
}) => {
  await page.emulateMedia({ contrast: "more" });
  await openExamples(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await page.getByRole("checkbox", { name: "Liquid glass menus" }).check();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "File", exact: true }).click();
  expect(await look(page.getByRole("menu"))).toEqual({
    opacity: 1,
    blurred: false,
  });
});

test("liquid glass gives way to solid menus for less transparency", async ({
  page,
}) => {
  const browser = await page.context().newCDPSession(page);
  await browser.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  });
  await openExamples(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  await page.getByRole("checkbox", { name: "Liquid glass menus" }).check();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "File", exact: true }).click();
  expect(await look(page.getByRole("menu"))).toEqual({
    opacity: 1,
    blurred: false,
  });
});

test("a slider sets how transparent liquid glass is, and it is kept", async ({
  page,
}) => {
  await openExamples(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Theme", exact: true }).click();
  const slider = page.getByRole("slider", { name: "Glass transparency" });
  await expect(slider).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Liquid glass menus" }).check();
  await expect(slider).toHaveValue("30");
  const tint = (selector: string) =>
    page.locator(selector).evaluate((node) => {
      const { backgroundColor } = getComputedStyle(node, "::after");
      return Number(/\/ ([\d.]+)\)$/.exec(backgroundColor)?.[1] ?? 1);
    });
  // The sample is glass itself and follows the slider.
  await expect(page.locator(".glass-sample .popover")).toHaveAttribute(
    "data-lens",
    "backdrop",
  );
  expect(await tint(".glass-sample .popover")).toBeCloseTo(0.7);
  await slider.fill("60");
  expect(await tint(".glass-sample .popover")).toBeCloseTo(0.4);
  await slider.fill("0");
  expect(await tint(".glass-sample .popover")).toBe(1);
  await slider.fill("60");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "File", exact: true }).click();
  await expect(page.getByRole("menu")).toHaveAttribute("data-lens", "backdrop");
  expect(await tint(".app-menu")).toBeCloseTo(0.4);
});
