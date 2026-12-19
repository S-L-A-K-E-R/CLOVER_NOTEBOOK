import { test, expect } from "@playwright/test";

test("wide and tall output scrolls inside its cell without reflowing columns", async ({
  page,
}) => {
  await page.goto("./");
  const long = Array.from(
    { length: 120 },
    (_, i) => i + "  " + "0123456789".repeat(40),
  ).join("\n");
  const cells = [long, "small"].map((text) => ({
    kind: "code",
    source: 'puts("example");',
    output: { text, series: [] },
  }));
  await page.locator('input[type="file"]').setInputFiles({
    name: "output.ccnb",
    mimeType: "text/plain",
    buffer: Buffer.from(
      JSON.stringify({ format: "clover-c-notebook", version: 1, cells }),
    ),
  });
  const result = page.getByRole("region", { name: "Cell 1 output" });
  await expect(result).toHaveText(long);
  const short = page.getByRole("region", { name: "Cell 2 output" });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(result).toHaveCSS("white-space", "pre");
    expect(
      await result.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        el.scrollLeft = el.scrollWidth;
        return el.scrollTop > 0 && el.scrollLeft > 0 && el.clientHeight <= 336;
      }),
    ).toBe(true);
    expect(
      await short.evaluate(
        (el) =>
          el.clientHeight === el.scrollHeight &&
          el.clientWidth === el.scrollWidth,
      ),
    ).toBe(true);
    expect(
      await page
        .locator(".notebook-scroll")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await page.getByLabel("Hide output", { exact: true }).first().click();
  await expect(result).toBeHidden();
  await page.getByLabel("Show output", { exact: true }).click();
  await expect(result).toHaveText(long);
});
