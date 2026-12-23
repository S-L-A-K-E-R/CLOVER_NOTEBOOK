import { expect, test } from "@playwright/test";

test("only the Run button that was clicked lights up", async ({ page }) => {
  await page.goto("./");
  const titles = page.locator(".menubar");
  const title = titles.getByRole("button", { name: "Run", exact: true });
  const options = page.getByRole("button", { name: "Run options" });
  const menu = page.getByRole("menu");
  const button = page.locator(".run");
  const background = () =>
    button.evaluate((element) => getComputedStyle(element).backgroundColor);
  await expect(options).toBeVisible();
  // The button can still be fading in from its first color.
  await button.evaluate((element) =>
    Promise.all(element.getAnimations().map(({ finished }) => finished)),
  );
  const resting = await background();

  await options.click();
  await expect(menu).toBeVisible();
  await expect(options).toHaveAttribute("aria-expanded", "true");
  await expect.poll(background).not.toBe(resting);
  await expect(titles.locator(".picked")).toHaveCount(0);

  await page.locator(".curtain").click();
  await expect.poll(background).toBe(resting);

  await title.click();
  await expect(menu).toBeVisible();
  await expect(title).toHaveClass("picked");
  await expect(options).toHaveAttribute("aria-expanded", "false");
  await expect.poll(background).toBe(resting);
});

test("File actions without a file leaves the File menu title unlit", async ({
  page,
}) => {
  await page.goto("./");
  const close = page.locator(".tab").getByRole("button", { name: /^Close/ });
  await expect(close.first()).toBeAttached();
  while (await close.count()) {
    const left = await close.count();
    await close.first().click();
    await expect(close).toHaveCount(left - 1);
  }
  await page.getByRole("button", { name: "File actions" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.locator(".menubar .picked")).toHaveCount(0);
});
