import { expect, test } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

test("Tab and Enter write real tabs in a Makefile and spaces elsewhere", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "main.c": strToU8("int x;\n"),
        Makefile: strToU8("# rules\n"),
        "CMakeLists.txt": strToU8("# build\n"),
      }),
    ),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await expect(page.locator(".tab.current")).toContainText("main.c");
  const lines = page.locator(".cm-line");
  const type = async (file: string, first: string) => {
    await page.getByTitle(file, { exact: true }).first().click();
    await expect(page.locator(".tab.current")).toContainText(file);
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(first);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.type("one");
    await page.keyboard.press("Enter");
    await page.keyboard.type("two");
  };

  await type("Makefile", "all:");
  await expect(page.locator("footer")).toContainText("Tab size: 4");
  expect(await lines.allTextContents()).toEqual([
    "# rules",
    "all:",
    "\tone",
    "\ttwo",
  ]);
  await page.keyboard.press("Shift+Tab");
  expect((await lines.allTextContents()).at(-1)).toBe("two");

  // Changing the indent setting must not bring the spaces back.
  await page.locator("footer").getByText("Tab size: 4").click();
  await page
    .locator("dialog select")
    .filter({ hasText: "2 spaces" })
    .selectOption("2");
  await page.keyboard.press("Escape");
  await expect(page.locator("footer")).toContainText("Tab size: 2");
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Home");
  await page.keyboard.press("Tab");
  expect((await lines.allTextContents()).at(-1)).toBe("\ttwo");

  await type("CMakeLists.txt", "f(");
  await expect(page.locator("footer")).toContainText("Spaces: 2");
  expect((await lines.allTextContents()).slice(-2)).not.toContain("\tone");
  expect((await lines.allTextContents()).join("\n")).toContain("\n  one");
});
