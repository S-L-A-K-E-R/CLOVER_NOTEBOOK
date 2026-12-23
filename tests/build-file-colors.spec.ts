import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";

const project = {
  "main.c": strToU8("int main(void) { return 0; }\n"),
  Makefile: strToU8(
    "CC := gcc # compiler\n\nall: main.o\n\t$(CC) -o app main.o\n",
  ),
  "lib/CMakeLists.txt": strToU8(
    'if(WIN32)\n  message(STATUS "Windows")\nendif()\n',
  ),
};

// The color of a word in the editor and the theme color it should have.
async function expectColor(page: Page, word: string, variable: string) {
  const token = page.locator(".cm-line span", { hasText: word }).first();
  const expected = await page.evaluate((name) => {
    const sample = document.body.appendChild(document.createElement("i"));
    // The theme's own value, not a step of the blend after a theme change.
    sample.style.color = document.documentElement.style.getPropertyValue(
      "--" + name,
    );
    const { color } = getComputedStyle(sample);
    sample.remove();
    return color;
  }, variable);
  await expect(token).toHaveCSS("color", expected);
}

test("Makefile and CMake files get their colors from the theme", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync(project)),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await expect(page.locator(".tab.current")).toContainText("main.c");

  await page.getByTitle("Makefile", { exact: true }).click();
  await expect(page.locator("footer")).toContainText("Makefile");
  await expectColor(page, "# compiler", "comment");
  await expectColor(page, "all", "fn");
  await expectColor(page, "CC", "meta");

  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expectColor(page, "# compiler", "comment");

  await page.getByRole("button", { name: "Expand all folders" }).click();
  await page.getByTitle("lib/CMakeLists.txt", { exact: true }).click();
  await expect(page.locator("footer")).toContainText("CMake");
  await expectColor(page, "endif", "keyword");
  await expectColor(page, "message", "fn");
  await expectColor(page, "STATUS", "type");
  await expectColor(page, '"Windows"', "string");
});
