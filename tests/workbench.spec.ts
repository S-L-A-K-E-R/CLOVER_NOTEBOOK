import { test, expect, type Page } from "@playwright/test";
import { libraries } from "../src/libraries.ts";
import { openExamples, skipSetup } from "./examples";
const run = (p: Page) => p.locator(".run button").first().click();
const done = (p: Page) => expect(p.locator(".run")).not.toHaveClass(/stop/);
const main = (p: Page) =>
  p
    .locator(".tab")
    .filter({ hasText: "main.c" })
    .locator("button")
    .first()
    .click();
const terminal = (p: Page) => p.locator(".console");
const cellAt = (p: Page, number: number) => p.locator(".cell").nth(number - 1);
const executionMode = (p: Page) =>
  p.getByRole("button", { name: /^Notebook execution mode ·/ });
async function setMode(p: Page, name: "Free" | "Top to bottom") {
  await executionMode(p).click();
  await p
    .getByRole("group", { name: "Execution modes" })
    .getByRole("button", { name, exact: true })
    .click();
  await expect(executionMode(p)).toHaveAccessibleName(
    `Notebook execution mode · ${name}`,
  );
}
async function runCell(p: Page, number: number) {
  await cellAt(p, number).locator(".play-cell").click();
  await done(p);
}
async function notebook(p: Page, name: string, sources: string[]) {
  await setFiles(p, {
    [name]: JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: sources.map((source) => ({ kind: "code", source })),
    }),
  });
  await expect(p.locator(".tab.current")).toContainText(name);
  // The notebook moves a few pixels while it opens.
  await expect
    .poll(() =>
      p.locator(".notebook").evaluate((node) => node.getAnimations().length),
    )
    .toBe(0);
}
async function source(p: Page, text: string, index = 0) {
  const area = p.locator(".cm-content").nth(index);
  await area.click();
  await p.keyboard.press("Control+a");
  await p.keyboard.insertText(text);
}
async function setFiles(p: Page, files: Record<string, string>) {
  await p.locator('input[type="file"]').setInputFiles(
    Object.entries(files).map(([name, value]) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(value),
    })),
  );
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await openExamples(page);
  await expect(page.locator(".plot canvas")).toBeVisible();
});
// The 540 ms highlight can finish before the next browser round trip.
// Pause only the real badge animation while we inspect its keyframes.
async function holdSaveHighlight(page: Page) {
  await page.locator(".saved").evaluate((badge) => {
    const animate = badge.animate.bind(badge);
    badge.animate = (...args) => {
      const animation = animate(...args);
      animation.pause();
      return animation;
    };
  });
}
test("Ctrl+S highlights autosave without exporting or moving focus, Shift downloads", async ({
  page,
}) => {
  const downloads: string[] = [];
  page.on("download", (file) => downloads.push(file.suggestedFilename()));
  const badge = page.locator(".saved");
  await source(page, "int saved = 42;");
  await holdSaveHighlight(page);
  await page.keyboard.press("Control+s");
  await expect(page.locator(".cm-content").first()).toBeFocused();
  await expect(badge).toHaveText("Saved locally");
  await page.keyboard.press("Control+s");
  expect(await badge.evaluate((el) => el.getAnimations().length)).toBe(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Meta+s");
  const frames = await badge.evaluate((el) => {
    const [animation] = el.getAnimations();
    animation.play();
    return (animation.effect as KeyframeEffect).getKeyframes();
  });
  expect(frames.some((frame) => frame.transform)).toBe(false);
  await expect
    .poll(() => badge.evaluate((el) => el.getAnimations().length))
    .toBe(0);
  expect(downloads).toEqual([]);

  const pending = page.waitForEvent("download");
  await page.keyboard.press("Control+Shift+s");
  expect((await pending).suggestedFilename()).toBe("signals.ccnb");
  await page.reload();
  await expect(page.locator(".cm-content").first()).toContainText(
    "int saved = 42;",
  );
});

test("Explorer keeps checked files on Ctrl+S and downloads a single checked file directly", async ({
  page,
}) => {
  const box = page
    .locator(".file-row")
    .filter({ hasText: "main.c" })
    .getByRole("checkbox");
  const downloads: string[] = [];
  page.on("download", (file) => downloads.push(file.suggestedFilename()));
  await box.check();
  await holdSaveHighlight(page);
  await page.keyboard.press("Control+s");
  await expect(box).toBeChecked();
  await expect(box).toBeFocused();
  await expect(page.locator(".tab.current")).toContainText("signals.ccnb");
  expect(
    await page.locator(".saved").evaluate((el) => el.getAnimations().length),
  ).toBe(1);
  const pending = page.waitForEvent("download");
  await page.keyboard.press("Meta+Shift+s");
  await pending;
  expect(downloads).toEqual(["main.c"]);
});

test("notebook runs real math, exports .ccnb, restores locally, imports and runs offline", async ({
  page,
  context,
}) => {
  await source(
    page,
    '#include <math.h>\n#include "plot.h"\ndouble amplitude = sqrt(16);\nplot("run",1,amplitude);',
  );
  await run(page);
  await expect(page.locator(".output pre")).toHaveText("Peak-to-peak: 8.00");
  await expect(page.locator(".legend")).toHaveText("run");
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  const pending = page.waitForEvent("download");
  await page.locator(".tabline [aria-label='Download file']").click();
  const d = await pending;
  expect(d.suggestedFilename()).toBe("signals.ccnb");
  const data = await (
    await import("node:fs/promises")
  ).readFile(await d.path(), "utf8");
  expect(JSON.parse(data).cells[1].output.series[0].points).toEqual([[1, 4]]);
  await setFiles(page, { "imported.ccnb": data });
  await expect(page.locator(".tab.current")).toContainText("imported.ccnb");
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".tab.current")).toContainText("imported.ccnb");
  await page.getByText("Clear outputs", { exact: true }).click();
  await expect(page.locator(".plot")).toHaveCount(0);
  await run(page);
  await expect(page.locator(".output pre")).toHaveText("Peak-to-peak: 8.00");
});
test("compiler reuses verified binaries after a Pages rename, even offline", async ({
  page,
  context,
}) => {
  await notebook(page, "move.ccnb", ["int x ;", 'x = 42; printf("%d", x);']);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const cache = await caches.open("clover-llvm-22-v1");
    const assets = await (await fetch("./toolchain/assets.json")).json();
    for (const name of Object.keys(assets)) {
      const file = name + (name.endsWith(".gz") ? ".bin" : "");
      const response = await fetch("./toolchain/" + file);
      await cache.put("/CLOVER/toolchain/" + file, response);
    }
  });
  await context.setOffline(true);
  await runCell(page, 1);
  await expect(cellAt(page, 1).locator(".execution")).toHaveText("[1]");
  await runCell(page, 2);
  await expect(cellAt(page, 2).locator(".output pre")).toHaveText("42");
});

test("a stale Clang 404 retries once at the current Pages path", async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  await context.route("**/toolchain/bin/clang.wasm.gz.bin*", async (route) => {
    requests.push(route.request().url());
    if (requests.length === 1) await route.fulfill({ status: 404 });
    else await route.continue();
  });
  await notebook(page, "declaration.ccnb", [
    "/// Major comment\n// Normal comment\n\nint x ;",
  ]);
  await runCell(page, 1);
  await expect(cellAt(page, 1).locator(".execution")).toHaveText("[1]");
  const clang = new URL("toolchain/bin/clang.wasm.gz.bin", page.url()).href;
  expect(requests).toEqual([clang, expect.stringMatching(/^.+[?]retry=\d+$/)]);
  expect(requests[1].split("?")[0]).toBe(clang);
});

test("live repeated input, EOF, compiler errors, reruns and stop", async ({
  page,
}) => {
  await main(page);
  await source(
    page,
    `#include <stdio.h>
int main(void) {
  int a,b;
  printf("First? "); if(scanf("%d",&a)!=1)return 2;
  printf("Second? "); if(scanf("%d",&b)!=1)return 3;
  printf("Total=%d\\n",a+b);
  if(scanf("%d",&a)==EOF)puts("Done");
  return 0;
}`,
  );
  await run(page);
  await expect(terminal(page)).toContainText("First?");
  const input = page.getByLabel("Program input");
  await input.fill("19");
  await input.press("Enter");
  await expect(terminal(page)).toContainText("Second?");
  await input.fill("23");
  await input.press("Enter");
  await expect(terminal(page)).toContainText("Total=42");
  await input.press("Control+d");
  await expect(terminal(page)).toContainText("Done");
  await expect(terminal(page)).toContainText("exited with code 0");
  await source(page, "int main(void) {\n  return 3\n}");
  await run(page);
  await expect(page.locator(".problems")).toContainText("main.c:2");
  await page.locator(".problems button").first().click();
  await expect(page.locator(".location")).toContainText("Ln 2");
  await source(page, "int main(void){for(;;){}}");
  await run(page);
  // The previous status can still be fading out.
  await expect(page.locator(".progress:not(.leaving)")).toHaveText("Running");
  await run(page);
  await expect(terminal(page)).toContainText("Stopped");
  await source(page, "int main(void){return 17;}");
  await run(page);
  await expect(terminal(page)).toContainText("exited with code 17");
});
test("built-in library examples, headers, C17, virtual files, Wasm export", async ({
  page,
}) => {
  await main(page);
  for (const [name, output] of [
    ["cJSON", "Value: 42"],
    ["raymath", "Unit vector: 0.60, 0.80"],
    ["Math", "Distance: 13.00"],
  ]) {
    await source(page, libraries.find((l) => l.name === name)!.example);
    await run(page);
    await done(page);
    await expect(terminal(page)).toContainText(output);
  }
  await setFiles(page, {
    "in.txt": "test",
    "check.c": `#include <stdio.h>
#include "utils.h"
int main(void) {
  _Static_assert(__STDC_VERSION__ == 201710L, "expected C17");
  FILE *in = fopen("in.txt", "r"), *out = fopen("out.txt", "w");
  if(!in || !out)return 9;
  fprintf(out, "%c %.1f", fgetc(in), clamp(10, 0, 3));
  fclose(out); fclose(in);
  return 0;
}`,
  });
  await expect(page.locator(".tab.current")).toContainText("check.c");
  await run(page);
  await done(page);
  await expect(terminal(page)).toContainText("exited with code 0");
  await page.locator(".term-tabs").getByText("Files").click();
  await expect(page.locator(".problems")).toContainText("out.txt");
  await page.getByLabel("Run options").click();
  const wasm = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export WebAssembly" }).click();
  expect((await wasm).suggestedFilename()).toBe("check.wasm");
});
test("graphics worker renders frames on a browser canvas", async ({ page }) => {
  await page.getByLabel("Libraries", { exact: true }).click();
  await page.getByRole("button", { name: /^Visuals & games/ }).click();
  await page.getByText("Raylib 2D", { exact: true }).click();
  await page.getByText("Open example").click();
  await run(page);
  const canvas = page.locator(".game canvas");
  await expect(canvas).toBeVisible();
  expect(
    await canvas.evaluate((el: HTMLCanvasElement) =>
      Array.from(el.getContext("2d")!.getImageData(1, 1, 1, 1).data),
    ),
  ).toEqual([22, 24, 33, 255]);
  await canvas.press("Escape", { delay: 140 });
  await done(page);
});
test("new notebook, declarations, shift-enter, local history and mobile", async ({
  page,
}) => {
  await page.getByLabel("New…").click();
  await page.getByRole("menuitem", { name: "New notebook" }).click();
  await page.getByLabel("File name").fill("calc.ccnb");
  await page.getByText("Create", { exact: true }).click();
  await skipSetup(page);
  await page.locator(".nb-bar").getByText("Declarations").click();
  await source(page, "int twice(int x){return x*2;}", 1);
  await page.locator(".cell").nth(1).hover();
  await page.locator(".cell").nth(1).getByLabel("Move cell up").click();
  await runCell(page, 1);
  await source(page, 'printf("answer=%d",twice(21));', 1);
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator(".output pre")).toHaveText("answer=42");
  await page.getByLabel("History", { exact: true }).click();
  await page.getByText("Save snapshot").click();
  await expect(page.locator(".history-main").first()).toContainText(
    "Snapshot of calc.ccnb",
  );
  await page.locator(".history-step").first().hover();
  await page.getByLabel("Open this version as a copy").first().click();
  await expect(page.locator(".tab.current")).toContainText("calc-2.ccnb");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".run")).toBeInViewport();
  await expect(page.locator(".output pre")).toBeInViewport();
});

test("format, select C17, link two translation units, pass argv and reposition the terminal", async ({
  page,
}) => {
  await setFiles(page, { "helper.c": "int twice(int x){return 2*x;}" });
  await expect(page.locator(".tab.current")).toContainText("helper.c");
  await main(page);
  await source(
    page,
    '#include <stdio.h>\nint twice(int x);\nint main(int argc,char **argv){printf("%ld %d %d %s",__STDC_VERSION__,twice(21),argc,argv[1]);return 0;}',
  );
  await page.keyboard.press("Alt+Shift+f");
  await expect(page.locator(".toast")).toContainText("Formatted");
  await page.getByLabel("Settings", { exact: true }).click();
  await page.locator(".pref-tabs").getByText("Compiler").click();
  await page.getByLabel(/C standard.*Clang/).selectOption("c17");
  await page.getByLabel(/Link all source files/).check();
  await page.getByLabel(/Program arguments/).fill('"café noir"');
  await page.locator(".pref-tabs").getByText("Terminal").click();
  await page.locator(".pref select").first().selectOption("Right");
  await page.getByText("Done", { exact: true }).click();
  await run(page);
  await done(page);
  await expect(page.locator(".terminal.right")).toBeVisible();
  await expect(terminal(page)).toContainText("201710 42 2 café noir");
  for (const name of ["Floating", "Full screen", "Bottom"]) {
    await page.locator(".dock-button").click();
    await page.locator(".dock-menu").getByText(name, { exact: true }).click();
    await expect(terminal(page)).toBeInViewport();
  }
});
test("service-worker input fallback can resume scanf without JSPI", async ({
  page,
}) => {
  // Limit feature emulation to this test's disposable browser context.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const cache = await caches.open(
      (await caches.keys()).find((n) => n.startsWith("clover-shell-"))!,
    );
    const worker = (await cache.keys()).find((req) =>
      req.url.includes("/run.worker-"),
    )!;
    const source = await (await cache.match(worker))!.text();
    await cache.put(
      worker,
      new Response("WebAssembly.Suspending=undefined;\n" + source, {
        headers: { "Content-Type": "text/javascript" },
      }),
    );
  });
  await main(page);
  await source(
    page,
    '#include <stdio.h>\nint main(void){int n;printf("Number? ");if(scanf("%d",&n)==1)printf("Read %d",n);return 0;}',
  );
  await run(page);
  const input = page.getByLabel("Program input");
  await input.fill("29");
  await input.press("Enter");
  await expect(terminal(page)).toContainText("Read 29");
  await expect(terminal(page)).toContainText("exited with code 0");
});
test("the mode list shows short descriptions and opens full details only on request", async ({
  page,
}) => {
  const trigger = executionMode(page);
  const list = page.getByRole("group", { name: "Execution modes" });
  await trigger.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const free = list.getByRole("button", { name: "Free", pressed: true });
  await expect(free).toHaveAccessibleDescription(/variables/);
  await expect(
    list.getByRole("button", { name: "Top to bottom" }),
  ).toHaveAccessibleDescription(/first cell/);
  await expect(free).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    list.getByRole("button", { name: "Top to bottom" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await trigger.click();
  await list.getByText("More about execution modes…").click();
  await expect(list).toBeHidden();
  await expect(page.getByRole("dialog")).toContainText(
    "Changing modes resets variables",
  );
});

test("gap controls insert code and Markdown in place without shifting cells on hover", async ({
  page,
}) => {
  await notebook(page, "gaps.ccnb", ["int a = 1;", "int b = 2;", "int c = 3;"]);
  await cellAt(page, 3).locator(".cm-content").click();
  const gap = page.getByRole("group", { name: "Insert after cell 1" });
  await expect(page.locator(".add-between")).toHaveCount(2);
  await expect(gap).toHaveCSS("opacity", "0");
  const second = await cellAt(page, 2).boundingBox();
  await gap.hover();
  await expect(gap).toHaveCSS("opacity", "1");
  expect(await cellAt(page, 2).boundingBox()).toEqual(second);
  await gap.getByRole("button", { name: "Code" }).click();
  await expect(cellAt(page, 2).locator(".cm-content")).toBeFocused();
  await page.keyboard.insertText("int x = 4;");
  const next = page.getByRole("group", { name: "Insert after cell 2" });
  await next.hover();
  await next.getByRole("button", { name: "Markdown" }).click();
  await expect(cellAt(page, 3).locator(".cm-content")).toBeFocused();
  await page.keyboard.insertText("# Notes");
  await page.keyboard.press("Control+Enter");
  await expect(cellAt(page, 3).locator("h1")).toHaveText("Notes");
  await expect(page.locator(".cell .cm-content")).toHaveText([
    "int a = 1;",
    "int x = 4;",
    "int b = 2;",
    "int c = 3;",
  ]);
  await expect(page.locator(".add-end")).toBeVisible();
});

test("3 → 4 → 5 → 4 uses the latest value and leaves unrelated cells alone", async ({
  page,
}) => {
  await notebook(page, "order.ccnb", [
    "invalid @;",
    'puts("untouched");',
    "int x = 3;",
    'printf("%d", x);',
    "int x = 8;",
  ]);
  const printed = cellAt(page, 4).locator(".output pre");
  await runCell(page, 3);
  await runCell(page, 4);
  await expect(printed).toHaveText("3");
  await runCell(page, 5);
  await expect(printed).toHaveText("3");
  await expect(page.locator(".stale-label")).toHaveCount(0);
  await cellAt(page, 4).locator(".cm-content").click();
  await page.keyboard.press("Control+Enter");
  await expect(printed).toHaveText("8");
  await expect(page.locator(".execution")).toHaveText([
    "[ ]",
    "[ ]",
    "[1]",
    "[4]",
    "[3]",
  ]);
  await expect(page.locator(".output")).toHaveCount(1);
  await source(page, "x = 21;", 4);
  await runCell(page, 4);
  await expect(printed).toHaveText("8");
  await runCell(page, 5);
  await runCell(page, 4);
  await expect(printed).toHaveText("21");
  await page.getByLabel("Clear outputs").click();
  await expect(printed).toHaveCount(0);
  await runCell(page, 4);
  await expect(printed).toHaveText("21");
  await page.getByLabel("Restart session").click();
  await expect(page.locator(".execution")).toHaveText([
    "[ ]",
    "[ ]",
    "[ ]",
    "[ ]",
    "[ ]",
  ]);
  await runCell(page, 4);
  await expect(page.locator(".problems")).toContainText(
    "undeclared identifier 'x'",
  );
});

test("3 → 4 → 5 → 4 prints 8 in Free and 3 in Top to bottom", async ({
  page,
}) => {
  await notebook(page, "modes.ccnb", [
    'puts("First");',
    "#include <stdio.h>",
    "int x = 3;",
    'printf("%d", x);',
    'int x = 8; printf("Set %d", x);',
  ]);
  const printed = cellAt(page, 4).locator(".output pre");
  await expect(executionMode(page)).toContainText("Free");
  for (const n of [3, 4, 5, 4]) await runCell(page, n);
  await expect(printed).toHaveText("8");
  await expect(cellAt(page, 1).locator(".output")).toHaveCount(0);

  await setMode(page, "Free");
  await expect(cellAt(page, 4).locator(".stale-label")).toHaveCount(0);
  await setMode(page, "Top to bottom");
  await expect(page.locator(".execution")).toHaveText([
    "[ ]",
    "[ ]",
    "[ ]",
    "[ ]",
    "[ ]",
  ]);
  await expect(cellAt(page, 4).locator(".stale-label")).toBeVisible();
  for (const n of [3, 4, 5]) await runCell(page, n);
  await expect(cellAt(page, 1).locator(".output pre")).toHaveText("First");
  await expect(cellAt(page, 5).locator(".output pre")).toHaveText("Set 8");
  await cellAt(page, 4).locator(".cm-content").click();
  await page.keyboard.press("Control+Enter");
  await done(page);
  await expect(printed).toHaveText("3");
  await expect(page.locator(".execution")).toHaveText([
    "[1]",
    "[2]",
    "[3]",
    "[4]",
    "[ ]",
  ]);
  await expect(cellAt(page, 5).locator(".stale-label")).toBeVisible();
  await source(page, "int x = 19;", 2);
  await expect(cellAt(page, 4).locator(".stale-label")).toBeVisible();
  await expect(cellAt(page, 1).locator(".stale-label")).toHaveCount(0);
  await runCell(page, 4);
  await expect(printed).toHaveText("19");
  await run(page);
  await done(page);
  await expect(page.locator(".stale-label")).toHaveCount(0);
  await expect(printed).toHaveText("19");
  await setMode(page, "Free");
  await runCell(page, 4);
  await expect(page.locator(".problems")).toContainText(
    "undeclared identifier 'x'",
  );
});

test("ordered runs stop at the selection, prompt again and report errors at the source", async ({
  page,
}) => {
  await setFiles(page, {
    "ordered.ccnb": JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      executionMode: "top-to-bottom",
      cells: [
        { kind: "markdown", source: "# Ordered" },
        { kind: "declarations", source: "int twice(int x) { return x * 2; }" },
        { kind: "code", source: 'int x; printf("Value? "); scanf("%d",&x);' },
        { kind: "code", source: 'printf("%d",twice(x));' },
        { kind: "code", source: "invalid @;" },
      ],
    }),
  });
  await expect(executionMode(page)).toContainText("Top to bottom");
  const input = page.getByLabel("Program input");
  const printed = cellAt(page, 4).locator(".output pre");
  await cellAt(page, 4).locator(".cm-content").click();
  await page.keyboard.press("Shift+Enter");
  await input.fill("10");
  await expect(executionMode(page)).toBeDisabled();
  await input.press("Enter");
  await expect(printed).toHaveText("20");
  await page
    .getByText("Rerun ordered.ccnb · through cell 4", { exact: true })
    .click();
  await input.fill("21");
  await input.press("Enter");
  await expect(printed).toHaveText("42");
  await expect(page.locator(".execution")).toHaveText([
    "[1]",
    "[2]",
    "[3]",
    "[ ]",
  ]);
  await source(page, "int x = ;", 1);
  await runCell(page, 4);
  await expect(cellAt(page, 3).locator("pre.error")).toContainText(
    "cell-3.c:1",
  );
  await expect(printed).toHaveText("42");
  await expect(cellAt(page, 4).locator(".stale-label")).toBeVisible();
});

test("mode is local to the notebook and survives reload, download and import", async ({
  page,
}) => {
  await page.getByLabel("Run options").click();
  await page
    .getByRole("menuitem", { name: "Notebook execution mode…" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Top to bottom" })
    .click();
  await expect(executionMode(page)).toContainText("Top to bottom");
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(executionMode(page)).toContainText("Top to bottom");
  const download = page.waitForEvent("download");
  await page.locator(".tabline [aria-label='Download file']").click();
  const data = await (
    await import("node:fs/promises")
  ).readFile(await (await download).path(), "utf8");
  expect(JSON.parse(data).executionMode).toBe("top-to-bottom");
  await notebook(page, "another.ccnb", ["int x = 1;"]);
  await expect(executionMode(page)).toContainText("Free");
  await setFiles(page, { "reopened.ccnb": data });
  await expect(executionMode(page)).toContainText("Top to bottom");
  await page.setViewportSize({ width: 320, height: 760 });
  await expect(executionMode(page)).toBeInViewport({ ratio: 1 });
  await setMode(page, "Free");
  await main(page);
  await expect(executionMode(page)).toHaveCount(0);
});

test("repeated increments accumulate, errors roll back, and Run All starts fresh", async ({
  page,
}) => {
  await notebook(page, "counter.ccnb", [
    "int x = 3;",
    'printf("%d",++x);',
    "x = 8;",
  ]);
  const printed = cellAt(page, 2).locator(".output pre");
  await run(page);
  await expect(printed).toHaveText("4");
  await runCell(page, 2);
  await expect(printed).toHaveText("9");
  await source(page, "x = 99; return 3;", 2);
  await runCell(page, 3);
  await expect(terminal(page)).toContainText("exited with code 3");
  await runCell(page, 2);
  await expect(printed).toHaveText("10");
  await source(page, "x = 99; return 0;", 2);
  await runCell(page, 3);
  await runCell(page, 2);
  await expect(printed).toHaveText("11");
  await source(page, "x = 8;", 2);
  await run(page);
  await expect(printed).toHaveText("4");
  await expect(page.locator(".execution")).toHaveText(["[1]", "[2]", "[3]"]);
});

test("previous scanf answers and time values survive without repeated prompts or output", async ({
  page,
}) => {
  await notebook(page, "input.ccnb", [
    '#include <time.h>\nint x; puts("First?"); scanf("%d",&x); time_t t=time(NULL); printf("%lld",(long long)t);',
    'printf("%d at %lld",x,(long long)t);',
    'printf("Next? "); scanf("%d",&x);',
  ]);
  await cellAt(page, 1).locator(".play-cell").click();
  const input = page.getByLabel("Program input");
  await input.fill("13");
  await input.press("Enter");
  await done(page);
  const first = cellAt(page, 1).locator(".output pre");
  const stamp = (await first.innerText()).split("\n").at(-1);
  expect(stamp).toMatch(/^\d+$/);
  await runCell(page, 2);
  await expect(cellAt(page, 2).locator(".output pre")).toHaveText(
    `13 at ${stamp}`,
  );
  await expect(terminal(page)).not.toContainText("First?");
  await cellAt(page, 3).locator(".play-cell").click();
  await expect(terminal(page)).toContainText("Next?");
  await input.fill("71");
  await input.press("Enter");
  await done(page);
  await runCell(page, 2);
  await expect(cellAt(page, 2).locator(".output pre")).toHaveText(
    `71 at ${stamp}`,
  );
  await expect(terminal(page)).not.toContainText("Next?");
  await expect(first).toHaveText(`First?\n${stamp}`);
});

test("sessions follow cell identity across moves, survive tab switches and stay out of saved files", async ({
  page,
}) => {
  await notebook(page, "one.ccnb", ["int x = 7;", 'printf("%d",++x);']);
  await runCell(page, 1);
  await runCell(page, 2);
  await expect(page.locator(".output pre")).toHaveText("8");
  await cellAt(page, 2).hover();
  await cellAt(page, 2).getByLabel("Move cell up").click();
  await expect(page.locator(".execution")).toHaveText(["[2]", "[1]"]);
  await page.keyboard.press("Control+Backquote");
  await page.getByText("Rerun one.ccnb · cell 1", { exact: true }).click();
  await expect(cellAt(page, 1).locator(".output pre")).toHaveText("9");
  await page.getByLabel("Close panel").click();

  await notebook(page, "two.ccnb", ["int x = 40;", 'printf("%d",++x);']);
  await run(page);
  await expect(page.locator(".output pre")).toHaveText("41");
  await page
    .locator(".tab")
    .filter({ hasText: "one.ccnb" })
    .locator("button")
    .first()
    .click();
  await runCell(page, 1);
  await expect(page.locator(".output pre")).toHaveText("10");
  await expect(page.locator(".execution")).toHaveText(["[4]", "[1]"]);
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(page.locator(".output pre")).toHaveText("10");
  await expect(page.locator(".execution")).toHaveText(["[ ]", "[ ]"]);
  await runCell(page, 1);
  await expect(page.locator(".problems")).toContainText(
    "undeclared identifier 'x'",
  );
});

test("failed compilation leaves state intact and keeps physical diagnostic coordinates", async ({
  page,
}) => {
  await setFiles(page, {
    "split.ccnb": JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: [
        { kind: "code", source: "int counter = 7;" },
        { kind: "code", source: 'printf("%d",++counter);' },
        { kind: "code", source: "invalid @;" },
      ],
    }),
  });
  await expect(page.locator(".tab.current")).toContainText("split.ccnb");
  await runCell(page, 1);
  await page.locator(".play-cell").nth(1).click();
  await expect(page.locator(".output pre")).toHaveText("8");
  await run(page);
  await expect(page.locator(".problems")).toContainText("cell-3.c:1");
  await page.locator(".problems button").first().click();
  await expect(page.locator(".cell.active .cm-content")).toHaveText(
    "invalid @;",
  );
  await runCell(page, 2);
  await expect(cellAt(page, 2).locator(".output pre")).toHaveText("9");
});

test("switching tabs preserves undo, and workspace ZIP reopens without overwriting", async ({
  page,
}) => {
  await main(page);
  await source(page, "int main(void){return 9;}");
  await page.locator(".tab").first().locator("button").first().click();
  await main(page);
  await expect(page.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".cm-content")).toContainText("Hello, Clover!");
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator(".cm-content")).toContainText("return 9;");
  const pending = page.waitForEvent("download");
  await page.locator(".menubar").getByText("File").click();
  await page.getByRole("menuitem", { name: "Export workspace ZIP" }).click();
  const d = await pending;
  const buffer = await (
    await import("node:fs/promises")
  ).readFile(await d.path());
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "backup.zip", mimeType: "application/zip", buffer });
  await page.getByLabel("Destination").selectOption("both");
  await page.getByRole("button", { name: "Import files" }).click();
  await expect(page.locator(".file-row")).toHaveCount(6);
  await page
    .locator(".file-row")
    .filter({ hasText: "main-2.c" })
    .locator("button")
    .first()
    .click();
  await expect(page.locator(".cm-content")).toContainText("return 9;");
});
test("open a damaged notebook as text and render Markdown safely in a new mobile workspace", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await expect(page.locator(".sidebar")).toHaveCount(0);
  await expect(page.locator(".run")).toBeInViewport();
  await setFiles(page, { "broken.ccnb": "{}" });
  await expect(page.getByRole("status")).toContainText(
    "not a valid notebook, so it opened as text",
  );
  await expect(page.locator(".cm-content")).toHaveText("{}");
  await setFiles(page, {
    "notes.ccnb": JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: [
        {
          kind: "markdown",
          source:
            '# Notes\n<img src="invalid" onerror="bad()">\n<script>bad()</script>',
        },
      ],
    }),
  });
  await expect(page.locator(".prose")).toContainText("Notes");
  await expect(page.locator(".prose img,.prose script")).toHaveCount(0);
  await page.getByLabel("Toggle theme", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
test("an older tab cannot overwrite a newer local workspace", async ({
  page,
  context,
}) => {
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  const second = await context.newPage();
  await second.goto("./");
  await expect(second.locator(".tab.current")).toContainText("signals.ccnb");
  await main(page);
  await source(page, "int main(void){return 21;}");
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await main(second);
  await expect(second.locator(".saved")).toContainText("Unsaved");
  await second.keyboard.press("Control+s");
  await expect(second.locator(".saved.error")).toContainText("Unsaved");
  await second.reload();
  await expect(second.locator(".cm-content")).toContainText("return 21;");
});

test("C23 prints binary values on rerun and in mixed formats", async ({
  page,
}) => {
  await main(page);
  await page.getByRole("button", { name: "C standard" }).click();
  await page.getByRole("menuitem", { name: "C23" }).click();
  for (const value of [true, false]) {
    await source(
      page,
      `#include <stdio.h>
int main(void) {
    static_assert(__STDC_VERSION__ >= 202311L);
    bool hey = ${value};
    printf("Hello, over!\\n");
    printf("hey %b\\n", hey);
    return 0;
}`,
    );
    await run(page);
    await done(page);
    expect(await terminal(page).textContent()).toContain(
      `Hello, over!\nhey ${Number(value)}\n`,
    );
  }

  await source(
    page,
    `#include <stdio.h>
int main(void) {
    char buf[5];
    const char *fmt = "%#b";
    int n = snprintf(buf, sizeof buf, fmt, 10u);
    printf("%s (%d) %%b %.1f %#08b %#B %d\\n", buf, n, 2.5, 5u, 3u, 42);
    fprintf(stdout, "[%*.*b][%.0b][%#b] %llb\\n", -6, 4, 3u, 0u, 0u, 1ULL << 63);
    return printf("hey %b\\n", true) == 6 ? 0 : 1;
}`,
  );
  await run(page);
  await done(page);
  expect(await terminal(page).textContent()).toContain(
    "0b10 (6) %b 2.5 0b000101 0B11 42\n" +
      `[0011  ][][0] 1${"0".repeat(63)}\nhey 1\n`,
  );
  await expect(terminal(page)).toContainText("exited with code 0");
});

test("GNU23 notebook cells print binary values", async ({ page }) => {
  await page.getByLabel("Settings", { exact: true }).click();
  await page.locator(".pref-tabs").getByText("Compiler").click();
  await page.getByLabel(/C standard.*Clang/).selectOption("gnu23");
  await page.getByText("Done", { exact: true }).click();
  await notebook(page, "binary.ccnb", [
    "#include <stdio.h>\nbool hey = true;",
    'printf("hey %b, mask %#b\\n", hey, 10u);',
  ]);
  await runCell(page, 1);
  await runCell(page, 2);
  await expect(cellAt(page, 2).locator(".output pre")).toHaveText(
    "hey 1, mask 0b1010",
  );
});

test("compiler menus show ISO publication years and explain each optimization level", async ({
  page,
}) => {
  await page.getByRole("button", { name: "C standard" }).click();
  await expect(page.locator(".standard-year")).toHaveText([
    "2024",
    "2018",
    "2011",
    "1999",
    "1990",
  ]);
  await page.getByRole("menuitem", { name: "More compiler settings…" }).click();
  await expect(page.locator('option[value="c17"]')).toContainText("2018");
  const select = page.getByLabel(/^Optimization/);
  const help = page.locator(".pref").filter({ has: select }).locator("small");
  for (const [level, hint] of [
    ["0", "debugging"],
    ["1", "Basic"],
    ["2", "most"],
    ["3", "larger"],
    ["s", "smaller"],
  ]) {
    await select.selectOption(level);
    await expect(help).toContainText(hint);
  }
});

test("C23 downloads its newer C library only when it is needed, and lasts", async ({
  page,
}) => {
  const downloads: string[] = [];
  page.on("request", (request) => {
    const name = /toolchain\/lib\/(\w+)\.zip/.exec(request.url())?.[1];
    if (name) downloads.push(name);
  });
  await main(page);
  await source(
    page,
    '#include <stdio.h>\nint main(void) { printf("%ld\\n", __STDC_VERSION__); }',
  );
  await run(page);
  await done(page);
  await expect(terminal(page)).toContainText("201710");
  expect(downloads).toEqual([]);

  const toolbar = page.getByRole("button", { name: "C standard" });
  await toolbar.click();
  await page.getByRole("menuitem", { name: "C23" }).click();
  await expect(toolbar).toHaveText("C23");
  // It also has setjmp, clock and long double, which the older library lacks.
  await source(
    page,
    `#include <setjmp.h>
#include <stdbit.h>
#include <stdio.h>
#include <time.h>
static jmp_buf start;
int main(void) {
    constexpr int answer = 0b101010;
    if (setjmp(start) == 0) longjmp(start, 1);
    printf("%d %.1Lf %u %d\\n", answer, 2.5L, stdc_count_ones(7u), clock() >= 0);
}`,
  );
  await run(page);
  await done(page);
  await expect(terminal(page)).toContainText("42 2.5 3 1");
  expect(downloads).toEqual(["c"]);

  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(toolbar).toHaveText("C23");
  await page.setViewportSize({ width: 390, height: 820 });
  await page.getByLabel("Settings", { exact: true }).click();
  await page.locator(".pref-tabs").getByText("Compiler").click();
  const select = page.getByLabel(/C standard.*Clang/);
  await expect(select).toHaveValue("c23");
  await select.selectOption("gnu23");
  await expect(select).toHaveValue("gnu23");
});

test("an unknown saved standard falls back without losing code or preferences", async ({
  page,
}) => {
  await main(page);
  await source(page, "int main(void){return 17;}");
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  for (const [from, to] of [
    ["c2y", "C17"],
    ["gnu23", "GNU23"],
  ]) {
    await page.evaluate(async (standard) => {
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("clover-notebook-v1");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("workbench", "readwrite");
          const store = tx.objectStore("workbench");
          const current = store.get("current");
          current.onsuccess = () => {
            const saved = current.result;
            saved.settings.standard = standard;
            saved.settings.theme = "light";
            // Clover did not save this at the time.
            delete saved.settings.themeFromSystem;
            store.put(saved, "current");
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      });
    }, from);
    await page.reload();
    await expect(page.locator(".std")).toHaveText(to);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator(".cm-content")).toContainText("return 17;");
  }
});

test("documentation comments stand out only on parsed C comments in files and cells", async ({
  page,
}) => {
  await main(page);
  await source(
    page,
    [
      "/// Overview",
      "// Normal ///",
      "/**",
      " * Details",
      " **/ int x;",
      "/* Normal */",
      'char *text = "/// /** */";',
    ].join("\n"),
  );
  const docs = page.locator(".cm-doc-comment");
  await expect(docs).toHaveText(["/// Overview", "/**", " * Details", " **/"]);
  const normal = page.getByText("// Normal ///", { exact: true });
  for (const theme of ["dark", "light"]) {
    if (theme === "light")
      await page.getByLabel("Toggle theme", { exact: true }).click();
    await expect(normal).toHaveCSS("font-weight", "400");
    await expect(normal).toHaveCSS("font-style", "italic");
    await expect(docs.first()).toHaveCSS("font-weight", "700");
    await expect(docs.first()).not.toHaveCSS(
      "color",
      await normal.evaluate((el) => getComputedStyle(el).color),
    );
  }
  await source(page, "// Overview\n/* Details */");
  await expect(docs).toHaveCount(0);
  await notebook(page, "docs.ccnb", ["/// Cell", "/** Notes */"]);
  await expect(docs).toHaveText(["/// Cell", "/** Notes */"]);
});

test("Explorer checks ranges in both directions without opening files or hijacking editor shortcuts", async ({
  page,
}) => {
  const rows = page.locator(".file-row");
  const boxes = rows.getByRole("checkbox");
  const names = rows.locator(".file-name");
  const checked = rows.locator("input:checked");
  const shift = { modifiers: ["Shift"] as ["Shift"] };
  await boxes.first().click();
  await names.last().click(shift);
  await expect(checked).toHaveCount(3);
  await expect(page.locator(".tab.current")).toContainText("signals.ccnb");
  await boxes.nth(1).click(shift);
  await expect(checked).toHaveCount(2);
  await expect(boxes.last()).not.toBeChecked();
  const all = page.getByLabel("Select all files", { exact: true });
  await expect(all).toBeChecked({ indeterminate: true });
  await all.click();
  await expect(checked).toHaveCount(3);
  await all.click();
  await expect(checked).toHaveCount(0);
  await boxes.last().click();
  await boxes.first().click(shift);
  await expect(checked).toHaveCount(3);
  await names.nth(1).click({ modifiers: ["Control"] });
  await expect(boxes.nth(1)).not.toBeChecked();
  await names.first().press("Control+a");
  await expect(checked).toHaveCount(3);
  await page.getByRole("button", { name: "3 selected" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(checked).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(checked).toHaveCount(0);
  await boxes.last().press("Space");
  await page.getByLabel("Clear selection").click();
  await expect(checked).toHaveCount(0);
  await boxes.last().press("Space");
  await expect(checked).toHaveCount(1);
  await names.first().click();
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await page.keyboard.press("Control+a");
  await expect(checked).toHaveCount(0);
});

test("Explorer clears on the first click back in the workspace without stealing it", async ({
  page,
}) => {
  const rows = page.locator(".file-row");
  const boxes = rows.getByRole("checkbox");
  const checked = rows.locator("input:checked");
  const editor = page.locator(".cm-content").first();
  await boxes.first().check();
  await boxes.last().check();
  await editor.click();
  await expect(editor).toBeFocused();
  await expect(checked).toHaveCount(0);
  await expect(page.locator(".selection-menu")).toHaveCount(0);
  await expect(rows.first().locator(".file-check")).toHaveCSS("opacity", "0");
  await page.keyboard.insertText("/* editing */");
  await expect(editor).toContainText("/* editing */");

  // A new Shift-click must not reuse the previous range anchor.
  await rows
    .first()
    .locator(".file-name")
    .click({ modifiers: ["Shift"] });
  await expect(checked).toHaveCount(1);
  await main(page);
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await expect(checked).toHaveCount(0);
  await boxes.first().check();
  await page.locator(".files-scroll").click({ position: { x: 30, y: 145 } });
  await expect(checked).toHaveCount(0);
  await boxes.first().check();
  await page.locator(".selection-menu").click();
  await page.locator(".curtain").click({ position: { x: 900, y: 350 } });
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(checked).toHaveCount(0);
  await boxes.first().check();
  await page.getByLabel("Search", { exact: true }).click();
  await page.getByLabel("Explorer", { exact: true }).click();
  await expect(checked).toHaveCount(0);
});

test("Explorer menus target the checked group or a single unchecked file", async ({
  page,
}) => {
  const rows = page.locator(".file-row");
  const menu = page.getByRole("menuitem");
  const actions = page.getByRole("button", { name: "2 selected" });
  await page.getByLabel("Select main.c", { exact: true }).check();
  await page.getByLabel("Select utils.h", { exact: true }).check();
  await rows.nth(1).hover();
  await page.getByLabel("Options for signals.ccnb").click();
  await expect(menu).toHaveText([
    "Open",
    "New file",
    "New folder",
    "Rename",
    "Copy",
    "Paste",
    "Duplicate",
    "Copy path",
    "Download",
    "Print or export…",
    "Save snapshot",
    "Delete",
  ]);
  await expect(menu.locator("svg")).toHaveCount(12);
  await expect(menu.first()).toHaveCSS("height", "31px");
  await expect
    .poll(() =>
      menu.nth(1).evaluate((el) => getComputedStyle(el, "::before").height),
    )
    .toBe("1px");
  await menu.filter({ hasText: "Delete" }).click();
  await expect(page.getByRole("dialog")).toHaveAccessibleName(
    "Delete signals.ccnb?",
  );
  await page.getByText("Cancel", { exact: true }).click();
  await actions.click();
  await menu.filter({ hasText: "Open selected" }).click();
  await expect(page.locator(".tab")).toHaveCount(3);
  await rows.last().click({ button: "right" });
  await expect(menu.filter({ hasText: "Rename" })).toHaveCount(0);
  const pending = page.waitForEvent("download");
  await menu.filter({ hasText: "Download ZIP" }).click();
  const download = await pending;
  const bytes = await (
    await import("node:fs/promises")
  ).readFile(await download.path());
  const files = (await import("fflate")).unzipSync(bytes);
  expect(Object.keys(files)).toEqual(["main.c", "utils.h"]);
  await actions.click();
  await menu.filter({ hasText: "Duplicate" }).click();
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText("main-2.c");
  await expect(rows.nth(3)).toContainText("utils-2.h");
  await page.getByLabel("Options for main.c", { exact: true }).click();
  await menu.filter({ hasText: "Delete selected" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveText(["main.c", "utils.h"]);
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rows).toHaveCount(3);
  await expect(rows.locator("input:checked")).toHaveCount(0);
  await expect(page.locator(".tab")).toHaveCount(3);
  await page.getByLabel("History", { exact: true }).click();
  await expect(page.getByRole("button", { name: /^Deleted / })).toHaveCount(2);
});

test("Explorer reveals one checkbox on hover or focus, then all until cleared", async ({
  page,
}) => {
  const rows = page.locator(".file-row");
  const checks = rows.locator(".file-check");
  const names = rows.locator(".file-name");
  await expect(checks.first()).toHaveCSS("opacity", "0");
  const before = await names.first().boundingBox();
  await names.first().hover();
  await expect(checks.first()).toHaveCSS("opacity", "1");
  await expect(checks.last()).toHaveCSS("opacity", "0");
  await checks.first().click();
  await page.mouse.move(0, 0);
  await expect(checks.last()).toHaveCSS("opacity", "1");
  expect(await names.first().boundingBox()).toEqual(before);
  await page.keyboard.press("Escape");
  await expect(checks.last()).toHaveCSS("opacity", "0");
  await page.keyboard.press("Tab");
  await expect(checks.first()).toHaveCSS("opacity", "1");
});

test("Explorer copies all files, confirms Delete once and pastes after deletion", async ({
  page,
}) => {
  const rows = page.locator(".file-row");
  const checked = rows.locator("input:checked");
  await rows.first().getByRole("checkbox").press("Control+a");
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Delete");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem")).toHaveText([
    "main.c",
    "signals.ccnb",
    "utils.h",
  ]);
  await dialog.getByText("Cancel").click();
  await expect(checked).toHaveCount(3);
  await page.keyboard.press("Delete");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rows).toHaveCount(0);
  await page.keyboard.press("Control+v");
  await expect(checked).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("signals.ccnb");
  await page.getByLabel("Select all files", { exact: true }).click();
  await expect(checked).toHaveCount(0);
  await page.keyboard.press("Control+v");
  await expect(rows).toHaveCount(6);
  await expect(checked).toHaveCount(3);
  await expect(rows.nth(2)).toContainText("signals-2.ccnb");
  await expect(rows.nth(2).getByRole("checkbox")).toBeChecked();
  await rows.nth(2).locator(".file-name").click();
  await expect(page.locator(".plot canvas")).toBeVisible();
  await expect(page.locator(".output pre")).toContainText("Peak-to-peak");
});

test("deleting starts on Cancel, one Tab away from Delete", async ({
  page,
}) => {
  const rows = page.locator(".file-row");
  const dialog = page.getByRole("dialog");
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await rows.first().getByRole("checkbox").press("Control+a");
  await page.keyboard.press("Delete");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(rows).toHaveCount(3);

  // Opened with the mouse, for one file.
  await page.keyboard.press("Escape");
  await rows.first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await expect(cancel).toBeFocused();
  await expect(cancel).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Delete", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(rows).toHaveCount(2);

  await page.getByLabel("History", { exact: true }).click();
  await page.getByRole("button", { name: "Clear history" }).click();
  await expect(dialog).toHaveAccessibleName("Clear local history?");
  await expect(cancel).toBeFocused();
});

test("Explorer menu copy survives selection changes and editor shortcuts stay local", async ({
  page,
}) => {
  const rows = page.locator(".file-row");
  await rows.first().getByRole("checkbox").check();
  await rows.last().getByRole("checkbox").check();
  await rows.last().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Copy selected" }).click();
  await page.keyboard.press("Escape");
  await expect(rows.locator("input:checked")).toHaveCount(0);
  await rows.first().locator(".file-name").click();
  await source(page, "int edited;");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await rows.first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Paste" }).click();
  await expect(rows).toHaveCount(5);
  await expect(rows.locator("input:checked")).toHaveCount(2);
  await page.keyboard.press("Control+d");
  await expect(rows).toHaveCount(7);
  const pending = page.waitForEvent("download");
  await page.keyboard.press("Control+Shift+s");
  const download = await pending;
  const bytes = await (
    await import("node:fs/promises")
  ).readFile(await download.path());
  const files = (await import("fflate")).unzipSync(bytes);
  expect(Object.keys(files)).toEqual(["main-2.c", "utils-2.h"]);
  expect(new TextDecoder().decode(files["main-2.c"])).toContain(
    "Hello, Clover!",
  );
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await page.keyboard.press("Delete");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(rows).toHaveCount(7);
});

test.describe("touch Explorer", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("Select files exposes checkboxes without hover", async ({ page }) => {
    await page.getByLabel("Explorer", { exact: true }).tap();
    const rows = page.locator(".file-row");
    await expect(rows.first().locator(".file-check")).toHaveCSS("opacity", "0");
    await page.getByRole("button", { name: "Select files", exact: true }).tap();
    await expect(rows.last().locator(".file-check")).toHaveCSS("opacity", "1");
    await page.locator(".side-shade").tap({ position: { x: 330, y: 320 } });
    await page.getByLabel("Explorer", { exact: true }).tap();
    await expect(page.locator(".selection-menu")).toHaveCount(0);
    await page.getByRole("button", { name: "Select files", exact: true }).tap();
    await rows.first().getByRole("checkbox").tap();
    await rows.last().getByRole("checkbox").tap();
    await page.getByLabel("Options for utils.h").tap();
    await page.getByRole("menuitem", { name: "Delete selected" }).tap();
    await expect(page.getByRole("listitem")).toHaveText(["main.c", "utils.h"]);
  });
});

async function visualize(page: Page) {
  await page.getByRole("button", { name: "Run options" }).click();
  await page.getByText(/^Visualize (all cells|execution)$/).click();
}

test("visualize nested calls, input, loops and array updates without changing Run", async ({
  page,
}) => {
  await main(page);
  await source(
    page,
    `#include <stdio.h>
int fact(int n) {
  if (n <= 1) return 1;
  return n * fact(n-1);
}
int main(void) {
  int x = 0;
  scanf("%d", &x);
  int a[] = {1, 2, 3};
  for (int i=0; i<3; i++) a[i] += x;
  int answer = fact(a[1]);
  printf("result=%d\\n", answer);
  return 0;
}`,
  );
  await expect(page.locator(".visualizer")).toHaveCount(0);
  await visualize(page);
  const input = page.getByLabel("Program input");
  await input.fill("2");
  await input.press("Enter");
  const slider = page.getByLabel("Execution step", { exact: true });
  await expect(slider).toBeVisible();
  await expect(page.locator(".viz-line")).toContainText("main(void)");
  await page.getByLabel("Next step", { exact: true }).click();
  await expect(page.locator(".viz-vars")).toContainText("x0");
  await page.getByLabel("Previous step", { exact: true }).click();
  await expect(slider).toHaveValue("1");
  await slider.fill("6");
  await expect(page.locator(".viz-var .changed")).toContainText("[0]13");
  await slider.fill("14");
  await expect(page.locator(".viz-stack button")).toHaveCount(5);
  await expect(page.locator(".viz-vars")).toHaveText("n1");
  await expect(page.locator(".cm-playback")).toContainText("int fact(int n)");
  await page.locator(".viz-stack button").nth(1).click();
  await expect(page.locator(".viz-vars")).toHaveText("n4");
  await slider.fill("18");
  await expect(page.locator(".viz-result")).toHaveText("→ 24");
  await page.getByLabel("Last step", { exact: true }).click();
  await expect(page.locator(".viz-line")).toContainText("return 0;");
  await expect(page.locator(".viz-vars")).toContainText("answer24");
  await page.getByLabel("Play execution").click();
  await expect(slider).toHaveValue("2");
  await page.getByLabel("Pause playback").click();
  await page.locator(".term-tabs").getByText("Terminal").click();
  await expect(terminal(page)).toContainText("result=24");
  await expect(page.locator(".cm-playback")).toHaveCount(0);
  await source(
    page,
    '#include <stdio.h>\nint main(void){ puts("ordinary run"); }',
  );
  await run(page);
  await expect(terminal(page)).toContainText("ordinary run");
  await expect(page.locator(".term-tabs")).not.toContainText("Visualizer");
});

test("visualize all cells preserves free-mode session and saved output", async ({
  page,
}) => {
  await notebook(page, "steps.ccnb", [
    "int x = 1;",
    "x += 2;",
    'printf("%d", x);',
  ]);
  await runCell(page, 1);
  await runCell(page, 3);
  await expect(cellAt(page, 3).locator("pre")).toHaveText("1");
  await visualize(page);
  await page.getByLabel("Last step", { exact: true }).click();
  await page.getByLabel("Previous step", { exact: true }).click();
  await expect(page.locator(".viz-line")).toContainText("Cell 3 · L1");
  await expect(page.locator(".viz-vars")).toHaveText("x3");
  await expect(cellAt(page, 3).locator(".cm-playback")).toContainText("printf");
  await expect(cellAt(page, 3).locator("pre")).toHaveText("1");
  await runCell(page, 3);
  await expect(cellAt(page, 3).locator("pre")).toHaveText("1");
});

test("visualize limits recording without cutting off execution and clears highlights on edit", async ({
  page,
}) => {
  await main(page);
  await source(
    page,
    `#include <stdio.h>
int main(void) {
  int sum = 0;
  for (int i=0; i<2000; ++i) sum++;
  printf("total=%d", sum);
  return 0;
}`,
  );
  await visualize(page);
  await expect(page.locator(".viz-line")).toContainText("first 1500 steps");
  await page.getByLabel("Last step", { exact: true }).click();
  await expect(page.locator(".cm-playback")).toContainText("sum++");
  await source(page, "int main(void) {return 1;}");
  await expect(page.locator(".cm-playback")).toHaveCount(0);
  await page.locator(".term-tabs").getByText("Terminal").click();
  await expect(terminal(page)).toContainText("total=2000");
});
