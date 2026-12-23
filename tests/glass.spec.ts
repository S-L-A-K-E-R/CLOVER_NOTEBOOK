import { expect, test, type Locator } from "@playwright/test";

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
  await page.goto("./");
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
  await page.goto("./");
  await page.getByRole("button", { name: "File", exact: true }).click();
  expect(await look(page.getByRole("menu"))).toEqual({
    opacity: 1,
    blurred: false,
  });
});

test("the description beside a suggestion stays solid", async ({ page }) => {
  await page.goto("./");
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
