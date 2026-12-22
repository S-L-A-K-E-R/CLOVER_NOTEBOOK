import { test, expect } from "@playwright/test";

test("reload preserves 99 without execution, then run through rebuilds a replayable Free prefix", async ({
  page,
}) => {
  await page.goto("./");
  const cells = [
    'int x; scanf("%d",&x);',
    'printf("%d",x);',
    "x=99;",
    'printf("%d",x);',
  ].map((source) => ({ kind: "code", source }));
  await page.locator('input[type="file"]').setInputFiles({
    name: "saved.ccnb",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ format: "clover-c-notebook", version: 1, cells }),
    ),
  });
  await expect(page.locator(".tab.current")).toContainText("saved.ccnb");
  await page.keyboard.press("F5");
  const input = page.getByLabel("Program input");
  await input.fill("3");
  await input.press("Enter");
  const printed = page.locator(".cell").nth(1).locator("pre");
  await expect(printed).toHaveText("3");
  await page.locator(".play-cell").nth(1).click();
  await expect(printed).toHaveText("99");
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(printed).toHaveText("99");
  await expect(
    page.getByText("Saved output · session empty", { exact: true }),
  ).toHaveCount(2);
  await expect(input).toHaveCount(0);
  await expect(page.locator(".execution")).toHaveText([
    "[ ]",
    "[ ]",
    "[ ]",
    "[ ]",
  ]);
  await page.getByLabel("Run from the top through cell 2").click();
  await input.fill("7");
  await input.press("Enter");
  await expect(printed).toHaveText("7");
  await expect(page.locator(".execution")).toHaveText([
    "[1]",
    "[2]",
    "[ ]",
    "[ ]",
  ]);
  await expect(
    page.locator(".cell").nth(1).locator(".saved-output"),
  ).toHaveCount(0);
  const untouched = page.locator(".cell").last();
  await expect(untouched.locator("pre")).toHaveText("99");
  await expect(untouched.locator(".saved-output")).toContainText(
    "Saved output · not run in this session",
  );
  await expect(
    page.getByRole("button", { name: /Notebook execution mode · Free/ }),
  ).toBeVisible();
  await page.locator(".play-cell").last().click();
  await expect(page.locator(".cell").last().locator("pre")).toHaveText("7");
  await expect(input).toHaveCount(0);
  await expect(page.locator(".saved-output")).toHaveCount(0);
});
