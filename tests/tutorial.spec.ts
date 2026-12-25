import { expect, test, type Page } from "@playwright/test";

const start = (page: Page) => page.locator(".start-page");
const section = (page: Page) =>
  start(page).getByRole("region", { name: "Get started" });
const tab = (page: Page) =>
  page.locator(".tab").filter({ hasText: "getting-started.ccnb" });
const outputs = (page: Page) =>
  page.getByRole("region", { name: /^Cell \d+ output$/ });

async function openFromStartPage(page: Page) {
  const close = page.locator(".tab").getByRole("button", { name: /^Close / });
  while (await close.count()) await close.first().click();
  await section(page)
    .getByRole("button", { name: /Notebook tutorial/ })
    .click();
  await expect(tab(page)).toHaveClass(/current/);
}

test("every cell of the notebook tutorial runs", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".tab, .start-page").first()).toBeVisible();
  await openFromStartPage(page);
  await expect(
    page.getByRole("heading", { name: "Getting started with notebooks" }),
  ).toBeVisible();

  // The first steps, as the text describes them.
  await page.getByRole("button", { name: "Run cell 2 (Ctrl+Enter)" }).click();
  await expect(outputs(page)).toHaveText(["Hello from a cell!\n"], {
    timeout: 60_000,
  });

  await page.keyboard.press("F8");
  const input = page.getByLabel("Program input");
  await expect(input).toBeVisible({ timeout: 60_000 });
  await input.fill("41");
  await input.press("Enter");
  await expect(outputs(page)).toHaveText(
    [
      /^Hello from a cell!/,
      /5 x 7 = 35/,
      /I have 3 apples\./,
      /Now I have 5 apples\./,
      /The Clover Field: 200 pages left/,
      /"notebook" has 8 letters\.\s+The square root of 2 is 1\.4142\./,
      /Next year you will be 42\./,
      /Average: 19\.3 degrees\s+Warmest: Sat with 23\.5 degrees/,
      /Thu\s+21\.0\s+above average/,
    ],
    { timeout: 60_000 },
  );
  await expect(page.getByLabel(/A week of temperatures/)).toBeVisible();

  // "Now run only the second cell again. You get 7 apples."
  await page
    .locator(".cell")
    .filter({ hasText: "apples = apples + 2;" })
    .filter({ hasNot: page.locator(".prose") })
    .getByRole("button", { name: /^Run cell/ })
    .click();
  await expect(outputs(page).nth(3)).toHaveText(/Now I have 7 apples\./, {
    timeout: 60_000,
  });
});

test("opening the tutorial again returns to the same file", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator(".tab, .start-page").first()).toBeVisible();
  await openFromStartPage(page);
  const cells = page.locator(".cell");
  const count = await cells.count();
  await page.getByRole("button", { name: "Code", exact: true }).first().click();
  await expect(cells).toHaveCount(count + 1);

  await page.getByRole("button", { name: /^Close getting-started/ }).click();
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("menuitem", { name: "Notebook tutorial" }).click();
  await expect(cells).toHaveCount(count + 1);
  await expect(
    page.locator(".file-name", { hasText: "getting-started" }),
  ).toHaveCount(1);
});

test("the source file tutorial runs as its text says", async ({ page }) => {
  await page.goto("./");
  await section(page)
    .getByRole("button", { name: /Source file tutorial/ })
    .click();
  await expect(page.locator(".tab.current")).toContainText("getting-started.c");
  await expect(page.locator(".cm-content")).toContainText(
    "Getting started with a source file",
  );
  await page.getByTitle("Run (F8)", { exact: true }).click();
  const input = page.getByLabel("Program input");
  await expect(input).toBeVisible({ timeout: 60_000 });
  await input.fill("100");
  await input.press("Enter");
  const terminal = page.locator(".terminal");
  await expect(terminal).toContainText("Hello from Clover Notebook!");
  await expect(terminal).toContainText("That is 212.0 degrees Fahrenheit.");
  // Its first program must not greet anyone with warnings.
  await expect(page.getByTitle("Problems", { exact: true })).toHaveText("00");

  // Choosing it again returns to the same file.
  await page.getByRole("button", { name: /^Close getting-started/ }).click();
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("menuitem", { name: "Source file tutorial" }).click();
  await expect(page.locator(".tab.current")).toContainText("getting-started.c");
  await expect(
    page.locator(".file-name", { hasText: "getting-started" }),
  ).toHaveCount(1);
});

test("the source file tutorial is in the language of the interface", async ({
  page,
}) => {
  await page.goto("./?lang=fr");
  await page.locator("[aria-labelledby=start-guides] button").nth(1).click();
  const code = page.locator(".cm-content");
  await expect(code).toContainText("Découvrir les fichiers source");
  await expect(code).toContainText('printf("Hello from Clover Notebook!\\n");');
});

test("the tutorial is in the language of the interface", async ({ page }) => {
  await page.goto("./?lang=ar");
  await page.locator("[aria-labelledby=start-guides] button").first().click();
  const notes = page.locator(".cell.md .prose");
  await expect(notes.first()).toContainText("البدء مع الدفاتر");
  await expect(notes.first()).toHaveCSS("direction", "rtl");
  // The program is the same one, and its lines still start on the left.
  await expect(page.locator(".cell").nth(1)).toContainText(
    'printf("Hello from a cell!\\n");',
  );
  await expect(page.locator(".prose pre").first()).toHaveCSS(
    "direction",
    "ltr",
  );
});
