import { expect, test, type Page } from "@playwright/test";

/** Opens these files, the last one in front, with C23 chosen. */
async function open(page: Page, files: Record<string, string>) {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles(
    Object.entries(files).map(([name, value]) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(value),
    })),
  );
  await expect(page.locator(".tab.current")).toContainText(
    Object.keys(files).at(-1)!,
  );
}
async function chooseC23(page: Page) {
  await page.getByRole("button", { name: "C standard" }).click();
  await page.getByRole("menuitem", { name: "C23" }).click();
}
async function runTool(page: Page, name: string) {
  await page.getByRole("button", { name: "Run options" }).click();
  await page.getByText(name, { exact: true }).click();
}

const program = `#include <stdbit.h>
#include <stdio.h>
#include <stdckdint.h>

enum level : unsigned char { low = 0b01, high = 0b10 };

static bool fits(int value) {
    int result;
    return !ckd_mul(&result, value, 1'000'000);
}
[[maybe_unused]] static int never(void) { return 1; }

int main(void) {
    constexpr int count = 3;
    int total = 0;
    typeof(&total) nothing = nullptr;
    for (auto i = 0; i < count; i++) {
        total += stdc_count_ones((unsigned)i);
    }
    if (fits(9999)) return 1;
    printf("%d %b %d\\n", total, high, nothing == nullptr);
    return 0;
}
`;

test("coverage, the profiler, variables and the visualizer work in C23", async ({
  page,
}) => {
  await open(page, { "modern.c": program });
  await chooseC23(page);
  await runTool(page, "Run with coverage");
  await expect(page.locator(".cm-coverage.missed").first()).toContainText(
    "never",
  );

  await runTool(page, "Profile execution");
  await expect(page.locator(".profile-report")).toContainText("fits");

  await page.getByRole("button", { name: "Variables", exact: true }).click();
  const watches = page.locator(".watches");
  await watches.getByRole("checkbox").check();
  await page.locator(".run button").first().click();
  await expect(page.locator(".console")).toContainText("2 10 1");
  await watches.getByRole("textbox").fill("total * 10");
  await watches.getByRole("textbox").press("Enter");
  await expect(
    watches.locator(".watch-row", { hasText: "total * 10" }),
  ).toContainText("20");

  await runTool(page, "Visualize execution");
  const slider = page.getByLabel("Execution step", { exact: true });
  await expect(slider).toBeVisible();
  await slider.fill((await slider.getAttribute("max"))!);
  await expect(page.locator(".viz-vars")).toContainText("total");
});

test("the C files of a C++ program can be in C23", async ({ page }) => {
  await open(page, {
    "bits.c": `#include <stdbit.h>
#include <stdlib.h>
int bits(unsigned value) {
    void *memory = malloc(8);
    free_sized(memory, 8);
    return stdc_count_ones(value);
}
`,
    "main.cpp": `#include <iostream>
#include <vector>
extern "C" int bits(unsigned value);
int main() {
    std::vector values{7u, 8u};
    for (auto value : values) std::cout << bits(value) << "\\n";
}
`,
  });
  // The menu shows the standard of the open file's language.
  await page.locator(".file-name", { hasText: "bits.c" }).click();
  await chooseC23(page);
  await page.locator(".file-name", { hasText: "main.cpp" }).click();
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("3\n1");
  await expect(page.locator(".console")).toContainText("exited with code 0");
});

test("completion offers what C23 has, and includes its header", async ({
  page,
}) => {
  await open(page, { "modern.c": "" });
  await chooseC23(page);
  await page.locator(".cm-content").first().click();
  await page.keyboard.insertText(
    "#include <stdlib.h>\n#include <std\nint main(void) { return 0; }",
  );
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await page.keyboard.type("b");
  const list = page.locator(".cm-tooltip-autocomplete");
  await expect(list).toContainText("stdbit.h");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    "#include <stdlib.h>\nint main(void) { strfr }",
  );
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("o");
  await page.keyboard.press("Control+Space");
  await expect(list).toContainText("strfromd");
});
