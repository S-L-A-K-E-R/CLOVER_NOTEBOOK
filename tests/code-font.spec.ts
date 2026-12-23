import { expect, test, type Page } from "@playwright/test";
import { codeFontIds, codeFonts } from "../src/codeFonts.ts";

const fontFiles = (page: Page) =>
  page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map(({ name }) => /on-demand\/(.+)-latin-\d+-.*\.woff2/.exec(name)?.[1])
      .filter((name) => name !== undefined),
  );
const openSettings = async (page: Page) => {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  return page.getByRole("dialog", { name: "Settings" });
};
// How far the cursor is from the end of the text on its line
const cursorError = (page: Page) =>
  page.evaluate(() => {
    const line = document.querySelector(".cm-line")!;
    const range = document.createRange();
    range.selectNodeContents(line);
    // An editor without focus hides its cursor, but still places it.
    const cursor = document.querySelector<HTMLElement>(".cm-cursor-primary")!;
    const { left } = cursor.parentElement!.getBoundingClientRect();
    return Math.abs(
      left +
        parseFloat(cursor.style.left) -
        range.getBoundingClientRect().right,
    );
  });

test("a code font is downloaded when chosen, kept, and fits the editor", async ({
  page,
}) => {
  await page.goto("./");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "wide.c",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "int a_long_line_of_code = 1234567890 + 1234567890 + 1234567890;",
      ),
    });
  await expect(page.locator(".tab.current")).toContainText("wide.c");
  const code = page.locator(".cm-content");
  await code.click();
  await page.keyboard.press("End");
  const characterWidth = () =>
    page.locator(".cm-line").evaluate((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      return range.getBoundingClientRect().width / line.textContent!.length;
    });
  const loaded = (name: string) =>
    page.evaluate(
      (name) =>
        [...document.fonts].some(
          ({ family, status }) =>
            family.replaceAll('"', "") === name && status === "loaded",
        ),
      name,
    );
  let settings = await openSettings(page);
  expect(await fontFiles(page)).toEqual([]);

  const current = settings.getByRole("button", { name: /^Code font/ });
  await expect(current).toHaveText("JetBrains Mono");
  await current.click();
  const choices = settings.getByRole("group", { name: "Code font" });
  await expect(choices.getByRole("button")).toHaveCount(codeFontIds.length);
  for (const id of codeFontIds.toReversed()) {
    const { name, width: ratio } = codeFonts[id];
    const choice = choices.getByRole("button", { name, exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(code).toHaveCSS("font-family", new RegExp(`^"?${name}"?,`));
    await expect.poll(() => loaded(name), name).toBe(true);
    // Some computers round the width of a character to whole pixels.
    await expect
      .poll(async () => Math.abs((await characterWidth()) - 14 * ratio), name)
      .toBeLessThanOrEqual(0.5);
    await expect.poll(() => cursorError(page), name).toBeLessThan(2);
  }
  await choices.getByRole("button", { name: "Cascadia Code" }).click();
  await settings.getByRole("button", { name: "Done" }).click();

  // The saved font is the only one downloaded at the next start.
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(code).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect([...new Set(await fontFiles(page))]).toEqual(["cascadia-code"]);
  await code.click();
  await page.keyboard.press("End");
  await expect.poll(() => cursorError(page)).toBeLessThan(2);
  settings = await openSettings(page);
  await expect(settings.getByRole("button", { name: /^Code font/ })).toHaveText(
    "Cascadia Code",
  );
});

test("fonts with ligatures join pairs of characters once these are on", async ({
  page,
}) => {
  await page.goto("./");
  const settings = await openSettings(page);
  await settings.getByRole("button", { name: /^Code font/ }).click();
  const samples = settings.getByRole("group", { name: "Code font" });
  await expect(samples).toBeVisible();
  const pictures = async () => {
    await page.evaluate(() => document.fonts.ready);
    const all = [];
    for (const id of codeFontIds)
      all.push(
        await samples
          .getByRole("button", { name: codeFonts[id].name, exact: true })
          .locator("code")
          .screenshot({ animations: "disabled" }),
      );
    return all;
  };
  const apart = await pictures();
  await settings.getByRole("checkbox", { name: "Font ligatures" }).check();
  const joined = await pictures();
  codeFontIds.forEach((id, i) =>
    expect(!joined[i].equals(apart[i]), codeFonts[id].name).toBe(
      codeFonts[id].ligatures,
    ),
  );
});
