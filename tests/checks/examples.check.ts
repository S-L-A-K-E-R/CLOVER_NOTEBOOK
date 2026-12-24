import { test, expect } from "@playwright/test";
import { cppExamples } from "../../src/cppExamples.ts";
import { libraries } from "../../src/libraries.ts";

const examples = {
  C: libraries,
  "C++": Object.entries(cppExamples).map(([header, example]) => ({
    header,
    ...example,
  })),
};

test("every library with an example in C has one in C++", () => {
  const inCpp = examples["C++"].map(({ header }) => header);
  expect(
    examples.C.map(({ header }) => header).filter((h) => !inCpp.includes(h)),
  ).toEqual([]);
});

for (const [language, all] of Object.entries(examples))
  test(`every ${language} example runs without a warning`, async ({ page }) => {
    await page.goto("./");
    const terminal = page.locator(".term-tabs button", { hasText: "Terminal" });
    const wrong: string[] = [];
    for (const { header, file, example } of all) {
      await page.locator('input[type="file"]').setInputFiles({
        name: file,
        mimeType: "text/plain",
        buffer: Buffer.from(example),
      });
      await expect(page.locator(".tab.current")).toContainText(file);
      await page.keyboard.press("F8");
      const run = page.locator(".run");
      const canvas = page.locator(".game canvas");
      if (example.includes("InitWindow") || header === "SDL3/SDL.h") {
        await expect(canvas).toBeVisible();
        await canvas.press("Escape", { delay: 180 });
      }
      if (example.includes("std::cin")) {
        const input = page.getByLabel("Program input");
        await input.fill("Clover");
        await input.press("Enter");
      }
      const output = page.locator(".console");
      // A chart, a sound or a window comes to the front by itself.
      await expect(async () => {
        await terminal.click();
        await expect(output).toContainText(/exited with code \d+/, {
          timeout: 500,
        });
        await expect(output).toContainText("Run " + file, { timeout: 500 });
      }).toPass({ timeout: 30000 });
      await expect(run).not.toHaveClass(/stop/);
      const text = await output.innerText();
      if (!text.includes("exited with code 0") || /warning:|error:/.test(text))
        wrong.push(`${header}: ${text}`);
    }
    expect(wrong).toEqual([]);
  });
