import { test, expect, type Page } from "@playwright/test";
import { libraries } from "../src/libraries.ts";

const example = (header: string) =>
  libraries.find((library) => library.header === header)!;
async function openExample(page: Page, header: string) {
  await page.goto("./");
  const { file, example: source } = example(header);
  await openFile(page, file, source);
}
async function openFile(page: Page, name: string, source: string) {
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from(source),
  });
  await expect(page.locator(".tab.current")).toContainText(name);
}
const notebook = (...sources: string[]) =>
  JSON.stringify({
    format: "clover-c-notebook",
    version: 1,
    cells: sources.map((source) => ({ kind: "code", source })),
  });
const panel = (page: Page, name: string) =>
  page.locator(".term-tabs button").filter({ hasText: name });

test("a program shows pictures and saves one as a PNG file", async ({
  page,
}) => {
  await openExample(page, "picture.h");
  await page.keyboard.press("F8");
  const picture = page.locator(".media img");
  await expect(picture).toBeVisible();
  const size = await picture.evaluate((image: HTMLImageElement) => [
    image.naturalWidth,
    image.naturalHeight,
  ]);
  await expect(page.locator(".media small")).toHaveText(size.join(" × "));
  const saved = page.waitForEvent("download");
  await page.locator(".media").getByRole("button").click();
  expect((await saved).suggestedFilename()).toMatch(/\.png$/);
});

test("a program makes a sound that plays once and can be saved", async ({
  page,
}) => {
  await openExample(page, "sound.h");
  await page.keyboard.press("F8");
  const sound = page.locator(".media audio");
  await expect(sound).toBeVisible();
  await expect
    .poll(() => sound.evaluate((audio: HTMLAudioElement) => audio.duration))
    .toBeGreaterThan(0.1);
  await expect
    .poll(() => sound.evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0);
  await sound.evaluate((audio: HTMLAudioElement) => audio.pause());
  // Looking at another panel and coming back must not start it again.
  await panel(page, "Problems").click();
  await panel(page, "Sounds").click();
  await expect(sound).toBeVisible();
  expect(await sound.evaluate((audio: HTMLAudioElement) => audio.paused)).toBe(
    true,
  );
  const saved = page.waitForEvent("download");
  await page.locator(".media").getByRole("button").click();
  expect((await saved).suggestedFilename()).toMatch(/\.wav$/);
});

test("charts and pictures of a notebook return after a reload", async ({
  page,
}) => {
  await page.goto("./");
  await openFile(
    page,
    "media.ccnb",
    notebook(
      `#include "plot.h"
plot_bar("2025", "Jan", 3);
plot_bar("2025", "Feb", 5);
double heat[] = {1, 2, 3, 4};
plot_heatmap("Heat", heat, 2, 2);`,
      `#include "picture.h"
unsigned char dots[] = {0, 255, 255, 0};
show_picture("Dots", dots, 2, 2, 1);`,
    ),
  );
  await page
    .getByRole("button", { name: /Run All/ })
    .first()
    .click();
  const charts = page.locator(".plot canvas");
  const picture = page.getByRole("img", { name: "Dots" });
  await expect(charts).toHaveCount(2);
  await expect(charts.first()).toHaveAttribute(
    "aria-label",
    /Bar chart of 2025/,
  );
  await expect(picture).toBeVisible();
  await charts.first().hover();
  await expect(page.locator(".plot").first()).toContainText(/Jan|Feb/);
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(charts).toHaveCount(2);
  await expect(picture).toBeVisible();
});

test("microui controls react to the mouse and the keyboard", async ({
  page,
}) => {
  await page.goto("./");
  await openFile(
    page,
    "press.c",
    `#include <stdio.h>
#include "microui_raylib.h"
int main(void) {
    static mu_Context ui;
    static char name[32];
    int count = 0;
    InitWindow(400, 300, "Press");
    mu_raylib_init(&ui);
    while (!WindowShouldClose()) {
        mu_raylib_input(&ui);
        mu_begin(&ui);
        if (mu_begin_window_ex(&ui, "Press", mu_rect(0, 0, 400, 300), MU_OPT_NOTITLE)) {
            mu_layout_row(&ui, 1, (int[]){-1}, 130);
            if (mu_button(&ui, "Add")) printf("pressed %d\\n", ++count);
            if (mu_textbox(&ui, name, sizeof name) & MU_RES_SUBMIT) printf("hello %s\\n", name);
            mu_end_window(&ui);
        }
        mu_end(&ui);
        BeginDrawing();
        ClearBackground(BLACK);
        mu_raylib_draw(&ui);
        EndDrawing();
    }
    puts("closed");
}
`,
  );
  await page.keyboard.press("F8");
  const canvas = page.getByLabel("Press", { exact: true });
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const at = (y: number) => ({
    position: { x: box.width / 2, y: (box.height * y) / 300 },
    delay: 120,
  });
  await canvas.click(at(60));
  await canvas.click(at(60));
  await canvas.click(at(210));
  await page.keyboard.type("Ada", { delay: 60 });
  await page.keyboard.press("Enter", { delay: 120 });
  await page.keyboard.press("Escape", { delay: 140 });
  await panel(page, "Terminal").click();
  const terminal = page.locator(".terminal");
  await expect(terminal).toContainText("closed");
  await expect(terminal).toContainText("pressed 1");
  await expect(terminal).toContainText("pressed 2");
  await expect(terminal).toContainText("hello Ada");
});

test("a library downloads when a program includes it, and then works offline", async ({
  page,
  context,
}) => {
  const downloads: string[] = [];
  page.on("request", (request) => {
    const file = request.url().match(/toolchain\/lib\/(.*)$/)?.[1];
    if (file) downloads.push(file);
  });
  await page.goto("./");
  await openFile(
    page,
    "plain.c",
    '#include <stdio.h>\nint main(void) { puts("plain"); }\n',
  );
  await page.keyboard.press("F8");
  const terminal = page.locator(".terminal");
  await expect(terminal).toContainText("Process exited with code 0");
  expect(downloads).toEqual([]);

  // The first download fails, and the next Run tries again.
  await context.route("**/toolchain/lib/*", (route) => route.abort());
  const { file, example: source } = example("sqlite3.h");
  await openFile(page, file, source);
  await page.keyboard.press("F8");
  await expect(page.locator("body")).toContainText(
    "Could not download the library for sqlite3.h. Check your connection and run again.",
  );
  await context.unroute("**/toolchain/lib/*");
  await page.keyboard.press("F8");
  await expect(terminal).toContainText("Emma (1815)");
  downloads.length = 0;

  await context.route("**/toolchain/lib/*", (route) => route.abort());
  await page.reload();
  await expect(page.locator(".tab.current")).toContainText(file);
  await page.keyboard.press("F8");
  await expect(terminal).toContainText("Emma (1815)");
  expect(downloads).toEqual([]);
});
