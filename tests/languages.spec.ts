import { test, expect, type Page } from "@playwright/test";

const root = (page: Page) => page.locator("html");
const chosen = (page: Page) => page.locator(".start-links select");
const saved = (page: Page, text: string) =>
  expect(page.locator(".saved")).toHaveText(text);

test("a language can be chosen and is remembered", async ({ page }) => {
  await page.goto("./");
  await expect(root(page)).toHaveAttribute("lang", "en");
  await chosen(page).selectOption("de");
  const file = page.getByRole("button", { name: "Datei", exact: true });
  await expect(file).toBeVisible();
  await expect(root(page)).toHaveAttribute("lang", "de");
  await saved(page, "Lokal gespeichert");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Neues Notebook" }),
  ).toBeVisible();

  // Someone who can't read a language still finds the way back.
  await page.locator("#rail-items button").last().click();
  const row = page.getByRole("dialog").locator(".pref", {
    hasText: "Language",
  });
  await row.locator("select").selectOption("en");
  await expect(
    page.getByRole("dialog", { name: "Settings", exact: true }),
  ).toBeVisible();
});

test("a link chooses the language only until the user does", async ({
  page,
}) => {
  await page.goto("./?lang=fr");
  await expect(root(page)).toHaveAttribute("lang", "fr");
  await expect(page).toHaveURL(/\/$/);
  await saved(page, "Enregistré localement");
  await page.reload();
  await expect(root(page)).toHaveAttribute("lang", "fr");

  await chosen(page).selectOption("es");
  await expect(root(page)).toHaveAttribute("lang", "es");
  await saved(page, "Guardado localmente");
  await page.goto("./?lang=it");
  await expect(root(page)).toHaveAttribute("lang", "es");
  await expect(page).toHaveURL(/\/$/);
});

test.describe("in a browser set to Japanese", () => {
  test.use({ locale: "ja-JP" });
  test("the interface starts in Japanese", async ({ page }) => {
    await page.goto("./");
    await expect(root(page)).toHaveAttribute("lang", "ja");
    await expect(page.getByText("新しいノートブック").first()).toBeVisible();
    await expect(chosen(page)).toHaveValue("auto");
  });
});

test("Arabic turns the interface around but not the code", async ({ page }) => {
  await page.goto("./?lang=ar");
  await expect(root(page)).toHaveAttribute("dir", "rtl");
  await page.locator(".file-name", { hasText: "main.c" }).click();
  const code = page.locator(".cm-content");
  await expect(code).toContainText("#include");
  const place = async (selector: string) =>
    (await page.locator(selector).first().boundingBox())!;

  const rail = await place(".rail");
  const sidebar = await place(".sidebar");
  const editor = await place(".cm-editor");
  expect(rail.x).toBeGreaterThanOrEqual(sidebar.x + sidebar.width - 1);
  expect(sidebar.x).toBeGreaterThanOrEqual(editor.x + editor.width - 1);
  // Line numbers stay on the left of the code.
  await expect(code).toHaveCSS("direction", "ltr");
  expect((await place(".cm-gutters")).x).toBeLessThan(
    (await place(".cm-content")).x,
  );

  // The sidebar grows when its edge is pulled into the page.
  const edge = await place(".side-size");
  const at = { x: edge.x + edge.width / 2, y: edge.y + 200 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - 80, at.y, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.round((await place(".sidebar")).width))
    .toBeGreaterThan(sidebar.width + 60);

  // A menu opens below its button, along the same right edge.
  const button = page.locator(".menubar button").first();
  await button.click();
  await expect
    .poll(async () => {
      const menu = await place(".popover");
      const { x, width } = (await button.boundingBox())!;
      return Math.abs(menu.x + menu.width - (x + width));
    })
    .toBeLessThan(4);
});

// Replaces every French text with its English text in ⟦marks⟧. Whatever has no
// marks on the page was written without t(), so it can't be translated.
async function markTranslations(page: Page) {
  await page.route("**/on-demand/fr-*.js", async (route) => {
    const file = await route.fetch();
    const code = (await file.text()).replace(
      /export\s*\{\s*(\w+) as default\s*\}/,
      (exported, catalog) => `
        for (const [english, text] of Object.entries(${catalog})) {
          const marked = "⟦" + english.split("||")[0] + "⟧";
          ${catalog}[english] = typeof text === "string" ? marked
            : Object.fromEntries(Object.keys(text).map((form) => [form, marked]));
        }
        ${exported}`,
    );
    await route.fulfill({ contentType: "text/javascript", body: code });
  });
}

const withoutMarks = (page: Page) =>
  page.evaluate(() => {
    // Code, names and the user's own texts. News are written in English.
    const own = `style, script, code, .cm-editor, .sleeping-code, .file-name,
      pre, .tab, .tree-root, .news, .start-news article, .language-select, .prose,
      .outline, .utf, .platform, .catalog-name, .legend, .chunk, [lang="en"]`;
    const names = new Set([
      ..."TODO FIXME BUG Clang CLOVER NOTEBOOK Alt GitHub".split(" "),
    ]);
    const found = new Set<string>();
    let depth = 0;
    const check = (text: string, element: Element) => {
      let outside = "";
      for (const sign of text)
        if (sign === "⟦") depth++;
        else if (sign === "⟧") depth--;
        else outside += depth ? " " : sign;
      if (outside.trim() === "sum / n, a[i]…") return;
      const words =
        outside.replace(/\w+\.ccnb/g, "").match(/\p{L}{3,}/gu) ?? [];
      if (words.some((word) => !names.has(word)) && !element.closest(own))
        found.add(text.trim());
    };
    // A marked text can continue in the next elements, for example in bold.
    const texts = document.createTreeWalker(document.body, 4);
    while (texts.nextNode())
      check(texts.currentNode.nodeValue!, texts.currentNode.parentElement!);
    for (const name of ["title", "aria-label", "placeholder"])
      for (const element of document.querySelectorAll(`[${name}]`)) {
        depth = 0;
        check(element.getAttribute(name)!, element);
      }
    return [...found];
  });

test("every text of the interface can be translated", async ({ page }) => {
  await markTranslations(page);
  await page.goto("./?lang=fr");
  await expect(page.getByText("⟦New notebook⟧")).toBeVisible();
  expect(await withoutMarks(page)).toEqual([]);

  const close = page.getByRole("button", { name: "⟦Close⟧" });
  for (const guide of await page
    .locator("[aria-labelledby=start-guides] button")
    .all()) {
    const name = (await guide.textContent())!;
    if (name.includes("tutorial") || name.includes("Guided tour")) continue;
    await guide.click();
    expect(await withoutMarks(page)).toEqual([]);
    await close.click();
  }

  await page.getByRole("button", { name: "⟦Guided tour⟧" }).click();
  const tour = page.locator(".tour-card");
  const next = tour.getByRole("button", { name: "⟦Next⟧" });
  await expect(next).toBeVisible();
  while (await next.isVisible()) {
    expect(await withoutMarks(page)).toEqual([]);
    await next.click();
  }
  expect(await withoutMarks(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(tour).toBeHidden();

  await page.locator(".file-name", { hasText: "signals.ccnb" }).click();
  await expect(page.locator(".nb-bar")).toBeVisible();
  for (const menu of await page.locator(".menubar button").all()) {
    await menu.click();
    await expect(page.locator(".app-menu")).toBeVisible();
    expect(await withoutMarks(page)).toEqual([]);
    await page.keyboard.press("Escape");
  }
  // The last four open windows or change the theme.
  const panels = await page.locator("#rail-items button").all();
  for (const panel of panels.slice(1, -3)) {
    await panel.click();
    expect(await withoutMarks(page)).toEqual([]);
  }
});
