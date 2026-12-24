import { test, expect, type Page } from "@playwright/test";
import { openExamples } from "./examples";

async function load(page: Page, name: string, text: string | string[]) {
  const data =
    typeof text === "string"
      ? text
      : JSON.stringify({
          format: "clover-c-notebook",
          version: 1,
          cells: text.map((source) => ({ kind: "code", source })),
        });
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from(data),
  });
  await expect(page.locator(".tab.current")).toContainText(name);
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await openExamples(page);
  await expect(page.locator(".plot canvas")).toBeVisible();
});

test("inline errors follow the compiled cell, clear on edit and never enter the source", async ({
  page,
}) => {
  await load(page, "problem.ccnb", ["int n = 2;", "n += missing;"]);
  await page.locator(".run button").first().click();
  const messages = page.locator(".cm-inline-message.error");
  await expect(messages).toHaveCount(1);
  await expect(
    page.locator(".cell").nth(1).locator(".cm-inline-message"),
  ).toHaveAttribute("data-message", /missing/);
  await expect(page.locator(".cm-content").nth(1)).toHaveText("n += missing;");
  expect(
    await messages.evaluate(
      (node) => getComputedStyle(node, "::after").content,
    ),
  ).toContain("missing");
  await page.locator(".cm-content").nth(1).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("n++;");
  await expect(messages).toHaveCount(0);
  await page.locator(".run button").first().click();
  await expect(page.locator(".run")).not.toHaveClass(/stop/);
  await expect(messages).toHaveCount(0);
});

test("inline warnings can be hidden without losing compiler diagnostics", async ({
  page,
}) => {
  await load(
    page,
    "warning.c",
    "int main(void) { int value = 42; value + 1; return 0; }",
  );
  await page.locator(".run button").first().click();
  await expect(page.locator(".cm-inline-message.warning")).toHaveAttribute(
    "data-message",
    /unused/,
  );
  await page.keyboard.press("Control+,");
  await page.getByRole("checkbox", { name: /Inline errors/ }).uncheck();
  await page.keyboard.press("Escape");
  await expect(page.locator(".cm-inline-message")).toHaveCount(0);
  await expect(page.locator(".cm-lintRange-warning")).toHaveCount(1);
});

test("parameter names require Ctrl and a caret or pointer inside a call", async ({
  page,
}) => {
  await load(
    page,
    "hint.c",
    "int sum(int left, int right){return left+right;}\nint main(void){return sum(12, 34);}",
  );
  const editor = page.locator(".cm-content"),
    hints = page.locator(".cm-parameter-hint");
  await editor.click();
  await page.keyboard.press("Control+End");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await page.mouse.move(5, 5);
  await expect(hints).toHaveCount(0);
  await page.keyboard.down("Control");
  await expect(hints).toHaveText(["left:", "right:"]);
  await page.keyboard.up("Control");
  await expect(hints).toHaveCount(0);
  await page.keyboard.press("Control+Home");
  await page.keyboard.down("Control");
  await expect(hints).toHaveCount(0);
  await editor.getByText("12", { exact: true }).hover();
  await expect(hints).toHaveCount(2);
  await page.keyboard.up("Control");
  await expect(hints).toHaveCount(0);
  await expect(editor).toContainText("sum(12, 34)");
});

test("holding Ctrl over a function's name shows its parameters, and Ctrl+click still opens what is under the pointer", async ({
  page,
}) => {
  await load(
    page,
    "hover.c",
    "int left_value = 12;\nint sum(int first_number, int second_number){return first_number+second_number;}\nint main(void){return sum(left_value, left_value);}",
  );
  const editor = page.locator(".cm-content"),
    hints = page.locator(".cm-parameter-hint"),
    tip = page.locator(".cm-signature"),
    call = page.locator(".cm-line").last();
  await call.getByText("sum", { exact: true }).hover();
  await expect(tip).toHaveCount(0);
  await page.keyboard.down("Control");
  await expect(tip).toHaveText("int sum(int first_number, int second_number)");
  await expect(tip.locator("strong")).toHaveCount(0);
  await expect(hints).toHaveText(["first_number:", "second_number:"]);
  // The labels moved this argument to the right. A click must not miss it.
  const argument = await call.evaluate((line) => {
    const text = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (text.nextNode()) {
      const at = text.currentNode.textContent!.lastIndexOf("left_value");
      if (at < 0) continue;
      range.setStart(text.currentNode, at);
      range.setEnd(text.currentNode, at + "left_value".length);
    }
    const { left, right, top, bottom } = range.getBoundingClientRect();
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  });
  await page.mouse.click(argument.x, argument.y);
  await page.keyboard.up("Control");
  await expect(hints).toHaveCount(0);
  await expect(page.locator(".cm-activeLine")).toHaveText(
    "int left_value = 12;",
  );
  await page.keyboard.press("Control+Home");
  await call.getByText("sum", { exact: true }).hover();
  // Alt belongs to the browser.
  await page.keyboard.down("Alt");
  await page.waitForTimeout(400);
  await expect(tip).toHaveCount(0);
  await page.keyboard.up("Alt");
  await expect(editor).toContainText("sum(left_value, left_value)");
});

test("F2 previews and renames a binding across cells with collision protection", async ({
  page,
}) => {
  await load(page, "scope.ccnb", ["int n=3;", "n++;", "int n=4;"]);
  const editors = page.locator(".cm-content");
  await editors.nth(1).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("F2");
  const modal = page.getByRole("dialog", { name: "Rename symbol" });
  await expect(modal).toContainText("2 occurrences");
  await modal.getByRole("textbox").fill("int");
  await modal.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(modal.getByRole("alert")).toBeVisible();
  await modal.getByRole("textbox").fill("counter");
  await modal.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(editors).toHaveText([
    "int counter=3;",
    "counter++;",
    "int n=4;",
  ]);
});

test("a #define in a notebook can be renamed from its definition or a use, by menu or F2", async ({
  page,
}) => {
  const cells = ['#define PATH_INPUT "input.txt"', "puts(PATH_INPUT);"];
  await load(page, "define.ccnb", cells);
  const editors = page.locator(".cm-content");
  const modal = page.getByRole("dialog", { name: "Rename symbol" });
  await editors
    .first()
    .getByText("PATH_INPUT", { exact: false })
    .first()
    .click({ button: "right", position: { x: 90, y: 8 } });
  const menu = page.getByRole("menu", { name: "Code actions" });
  await menu.getByRole("menuitem", { name: /Rename symbol/ }).click();
  await expect(modal).toContainText("2 occurrences");
  await modal.getByRole("textbox").fill("SOURCE");
  await page.keyboard.press("Enter");
  await expect(editors).toHaveText([
    '#define SOURCE "input.txt"',
    "puts(SOURCE);",
  ]);
  await editors.last().click();
  await page.keyboard.press("Home");
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("F2");
  await modal.getByRole("textbox").fill("PATH_INPUT");
  await page.keyboard.press("Enter");
  await expect(editors).toHaveText(cells);
});

test("a structure field is renamed in a notebook and its header, then navigated and restored", async ({
  page,
}) => {
  await load(page, "point.h", "struct point { int size; };");
  await load(page, "alone.c", "struct point { int size; };");
  await load(page, "field.ccnb", [
    '#include "point.h"',
    "struct point p = { .size = 1 }; struct { int size; } q = { 2 };",
    "p.size += q.size;",
  ]);
  const editors = page.locator(".cm-content");
  await editors.last().click();
  await page.keyboard.press("Home");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("F2");
  const modal = page.getByRole("dialog", { name: "Rename symbol" });
  await expect(modal).toContainText("3 occurrences in 2 files");
  await expect(modal.locator("li")).toContainText([
    "field.ccnb · Cell 2 · L1",
    "field.ccnb · Cell 3 · L1",
    "point.h · L1",
  ]);
  await modal.getByRole("textbox").fill("count");
  await page.keyboard.press("Enter");
  await expect(modal).toHaveCount(0);
  await expect(editors).toHaveText([
    '#include "point.h"',
    "struct point p = { .count = 1 }; struct { int size; } q = { 2 };",
    "p.count += q.size;",
  ]);
  await page.keyboard.press("Shift+F12");
  const references = page.getByRole("dialog", { name: "Find references" });
  await references.getByRole("button", { name: /point\.h/ }).click();
  await expect(page.locator(".tab.current")).toContainText("point.h");
  await expect(editors).toHaveText(["struct point { int count; };"]);
  await page.locator(".tab", { hasText: "alone.c" }).click();
  await expect(editors).toHaveText(["struct point { int size; };"]);
});

test("F12 navigates across notebook cells and Ctrl-click opens a workspace definition", async ({
  page,
}) => {
  await load(page, "goto.ccnb", ["int n=3;", "n++;"]);
  const editors = page.locator(".cm-content");
  await editors.nth(1).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("F12");
  await expect(editors.first()).toBeFocused();
  await expect(page.locator(".location")).toContainText("Ln 1, Col 6");
  await load(page, "mathlib.c", "int twice(int x){return 2*x;}");
  await load(page, "client.c", "int main(){return twice(4);}");
  await editors
    .getByText("twice", { exact: true })
    .click({ modifiers: ["Control"] });
  await expect(page.locator(".tab.current")).toContainText("mathlib.c");
  await expect(editors).toBeFocused();
});

test("TODO Explorer filters by tag and text and jumps to a notebook comment", async ({
  page,
}) => {
  await load(page, "tasks.ccnb", [
    'puts("// FIXME"); // TODO: first',
    "int i=0;\n// BUG: second",
  ]);
  await page
    .getByRole("button", { name: "TODO Explorer", exact: true })
    .click();
  const panel = page.getByRole("region", { name: "Workspace tasks" });
  await expect(panel.locator(".task-item")).toHaveCount(2);
  await panel.getByRole("button", { name: "BUG 1", exact: true }).click();
  await expect(panel.locator(".task-item")).toHaveCount(1);
  await panel.getByRole("searchbox").fill("second");
  await panel.locator(".task-item").click();
  await expect(page.locator(".cm-content").nth(1)).toBeFocused();
  await page.keyboard.insertText("DONE");
  await expect(panel.locator(".task-item")).toHaveCount(0);
});

test("an empty TODO Explorer shows one colored example for each tag", async ({
  page,
}) => {
  await load(page, "empty.c", "int main(void) { return 0; }");
  await page
    .getByRole("button", { name: "TODO Explorer", exact: true })
    .click();
  const panel = page.getByRole("region", { name: "Workspace tasks" });
  await expect(panel.getByRole("listitem")).toHaveText([
    "// TODO: check input",
    "// FIXME: wrong total",
    "// BUG: crash on empty file",
  ]);
  for (const tag of ["TODO", "FIXME", "BUG"]) {
    const color = await panel
      .getByRole("button", { name: `${tag} 0`, exact: true })
      .evaluate((button) => getComputedStyle(button).color);
    await expect(
      panel.getByRole("listitem").getByText(tag, { exact: true }),
    ).toHaveCSS("color", color);
  }
});

test("only the tag of a task is tinted in the code, with its color from the TODO Explorer", async ({
  page,
}) => {
  await load(
    page,
    "tags.c",
    [
      "// TODO: first",
      "/// fixme in documentation",
      "/*",
      " * BUG: third, not DEBUG",
      " */",
      'char *text = "// TODO"; int BUG;',
    ].join("\n"),
  );
  const marks = page.locator(".cm-content .cm-task");
  await expect(marks).toHaveText(["TODO", "fixme", "BUG"]);
  // Slanted letters would lean out of the background.
  for (const mark of await marks.all())
    await expect(mark).toHaveCSS("font-style", "normal");
  await page
    .getByRole("button", { name: "TODO Explorer", exact: true })
    .click();
  const listed = page
    .getByRole("region", { name: "Workspace tasks" })
    .locator(".task-item [data-tag]");
  const colors = (tags: typeof marks) =>
    tags.evaluateAll((all) => all.map((tag) => getComputedStyle(tag).color));
  // The word has the normal text color, on a tint of the color it has in the list.
  const tints = () =>
    marks.evaluateAll((all) =>
      all.map((tag) => {
        const { backgroundColor, color } = getComputedStyle(tag);
        const probe = document.body.appendChild(document.createElement("i"));
        const resolve = (value: string) => {
          probe.style.color = value;
          return getComputedStyle(probe).color;
        };
        const tint = (name: string) =>
          resolve(`color-mix(in srgb, var(--task-${name}) 30%, transparent)`);
        const name = ["todo", "fixme", "bug"].find(
          (name) => tint(name) === backgroundColor,
        );
        const plain = resolve("var(--fg)") === color;
        probe.remove();
        return plain ? name : `${name}, colored`;
      }),
    );
  const dark = [
    "rgb(108, 184, 255)",
    "rgb(255, 181, 46)",
    "rgb(255, 133, 133)",
  ];
  const light = ["rgb(11, 98, 214)", "rgb(152, 92, 0)", "rgb(208, 24, 47)"];
  await expect.poll(() => colors(listed)).toEqual(dark);
  await expect.poll(tints).toEqual(["todo", "fixme", "bug"]);
  await page.getByLabel("Toggle theme", { exact: true }).click();
  await expect.poll(() => colors(listed)).toEqual(light);
  await expect.poll(tints).toEqual(["todo", "fixme", "bug"]);

  await load(page, "tags.ccnb", ["int x; // BUG here"]);
  await expect(marks).toHaveText(["BUG"]);
});

test("the TODO hint moves below the tasks, folded until opened, and remembers it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 500 });
  await load(page, "hint.c", "int main(void) { return 0; }");
  const rail = page.getByRole("button", { name: "TODO Explorer", exact: true });
  await rail.click();
  const panel = page.getByRole("region", { name: "Workspace tasks" });
  const heading = panel.getByRole("button", { name: "How to add a task" });
  const examples = panel.getByRole("listitem");
  await expect(examples).toHaveCount(3);
  await expect(heading).toHaveCount(0);

  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText("// TODO: many\n".repeat(40));
  await expect(panel.locator(".task-item")).toHaveCount(40);
  await expect(heading).toHaveAttribute("aria-expanded", "false");
  await expect(examples).toHaveCount(0);
  await heading.click();
  await expect(heading).toHaveAttribute("aria-expanded", "true");
  await expect(examples).toHaveCount(3);
  // A long list scrolls behind the hint instead of pushing it away.
  await expect(heading).toBeInViewport({ ratio: 1 });
  await panel.locator(".task-item").last().scrollIntoViewIfNeeded();
  await expect(panel.locator(".task-item").last()).toBeInViewport();
  await expect(heading).toBeInViewport({ ratio: 1 });

  await rail.click();
  await expect(panel).toHaveCount(0);
  await rail.click();
  await expect(heading).toHaveAttribute("aria-expanded", "true");
  await heading.press("Enter");
  await expect(heading).toHaveAttribute("aria-expanded", "false");
  await expect(examples).toHaveCount(0);

  // Without tasks, the examples return to their place even when folded.
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("int x;");
  await expect(heading).toHaveCount(0);
  await expect(examples).toHaveCount(3);
});

test("format assistance explains actual Clang warnings without inserting code", async ({
  page,
}) => {
  const code =
    '#include <stdio.h>\nint main(void){\n float t=1; int n=0;\n printf("%d",t);\n scanf("%d",n);\n scanf("%lf",&t);\n return 0;\n}';
  await load(page, "format.c", code);
  await page.getByRole("button", { name: "Run", exact: true }).first().click();
  await page.getByRole("menuitem", { name: "Build only" }).click();
  await expect(page.locator(".cm-inline-message").first()).toHaveAttribute(
    "data-message",
    /%f/,
  );
  await page
    .locator(".term-tabs")
    .getByRole("button", { name: /Problems/ })
    .click();
  const panel = page.locator(".problems");
  await expect(panel).toContainText("&value");
  await expect(panel).toContainText("%lf for double *");
  await expect(panel).toContainText("format specifies type");
  await page.locator(".cm-content").click();
  const downloading = page.waitForEvent("download");
  await page.keyboard.press("Control+Shift+s");
  const stream = await (await downloading).createReadStream();
  let exported = "";
  for await (const chunk of stream) exported += chunk;
  expect(exported).toBe(code);
});

async function runTool(page: Page, name: string) {
  await page.getByRole("button", { name: "Run", exact: true }).first().click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}
test("coverage counts real branches beyond the playback limit and hides after edits", async ({
  page,
}) => {
  await load(
    page,
    "branches.c",
    `#include <stdio.h>
int main(void){
 int n=0;
 for(int i=0;i<2000;i++)
   n++;
 if(n++==2000)
   puts("yes");
 else
   puts("no");
 printf("%d",n);
 return 0;
}`,
  );
  await runTool(page, "Run with coverage");
  const panel = page.getByRole("region", { name: "Code coverage" });
  await expect(panel).toContainText("3/4 branch outcomes");
  await expect(panel).toContainText("True 2000 · False 1");
  await expect(page.locator(".cm-coverage.missed")).toContainText('puts("no")');
  await expect(
    page.locator(".cm-coverage").filter({ hasText: "n++;" }),
  ).toHaveAttribute("data-hits", "×2000");
  await panel.getByRole("checkbox").check();
  await expect(panel.locator(".coverage-row")).toHaveCount(2);
  await panel.locator(".missed").click();
  await expect(page.locator(".location")).toContainText("Ln 9");
  await page
    .locator(".term-tabs")
    .getByRole("button", { name: "Terminal" })
    .click();
  await expect(page.locator(".console")).toContainText("2001");
  await expect(page.locator(".cm-coverage")).toHaveCount(0);
  await page.locator(".cm-content").click();
  await page.keyboard.insertText(" ");
  await expect(page.locator(".term-tabs")).not.toContainText("Coverage");
});
test("coverage maps cells and leaves the Free session intact", async ({
  page,
}) => {
  await load(page, "count.ccnb", ["int n=1;", "n++;", 'printf("%d",n);']);
  await page.locator(".play-cell").first().click();
  await expect(page.locator(".run")).not.toHaveClass(/stop/);
  await runTool(page, "Run with coverage");
  await expect(page.locator(".coverage-report")).toContainText("3/3 lines");
  await page.locator(".coverage-row").nth(1).click();
  await expect(page.locator(".cm-content").nth(1)).toBeFocused();
  await page.locator(".play-cell").last().click();
  await expect(page.locator(".cell").last().locator(".output")).toContainText(
    "1",
  );
});

test("profiler counts actual recursion, uncalled functions and preserves output", async ({
  page,
}) => {
  await load(
    page,
    "profile.c",
    `#include <stdio.h>
int unused(void) { return 1; }
int factorial(int n) { if(n<=1) return 1; return n*factorial(n-1); }
int main(void){ printf("answer=%d",factorial(6)); return 0; }`,
  );
  await runTool(page, "Profile execution");
  const profile = page.getByRole("region", { name: "Execution profiler" });
  await expect(profile).toContainText("7 calls");
  await profile.getByRole("button", { name: "Calls", exact: true }).click();
  const rows = profile.locator("tbody tr");
  await expect(rows.first()).toContainText("factorial");
  await expect(rows.first().locator("td").nth(1)).toHaveText("6");
  await expect(rows.last().locator("td").nth(1)).toHaveText("0");
  await rows.first().getByRole("button").click();
  await expect(page.locator(".location")).toContainText("Ln 3");
  await page
    .locator(".term-tabs")
    .getByRole("button", { name: "Terminal" })
    .click();
  await expect(page.locator(".console")).toContainText("answer=720");
});

test("live watches track out-of-order cell runs, compare snapshots and reset per notebook", async ({
  page,
}) => {
  await load(page, "watched.ccnb", ["int x=3; int a[]={4,7};", "x++;", "x=8;"]);
  await page.getByRole("button", { name: "Variables", exact: true }).click();
  const panel = page.getByRole("region", { name: "Variable watches" });
  const field = panel.getByRole("textbox");
  await field.fill("x++");
  await field.press("Enter");
  await expect(panel.getByRole("alert")).toBeVisible();
  await field.fill("a[1]+x");
  await field.press("Enter");
  const watch = panel.locator(".watch-row").first();
  const cells = page.locator(".play-cell");
  await cells.first().click();
  await expect(watch.locator(".current")).toHaveText("10");
  await expect(panel.getByText("[4, 7]", { exact: true })).toBeVisible();
  await cells.nth(2).click();
  await expect(watch.locator(".current")).toHaveText("15");
  await expect(watch.locator(".before")).toContainText("10");
  await cells.nth(1).click();
  await expect(watch.locator(".current")).toHaveText("16");
  await page
    .getByRole("button", { name: "Restart session", exact: true })
    .click();
  await expect(watch.locator(".current")).toHaveText("—");
  await panel.getByRole("button", { name: "Remove watch a[1]+x" }).click();
  await expect(panel.locator(".watch-row")).toHaveCount(0);
});

test("Variables captures numeric C locals on Run, handles zero division and isolates files", async ({
  page,
}) => {
  await load(
    page,
    "values.c",
    "int main(){ int n=0; double x=2.5; unsigned long long big=18446744073709551615ULL; return 0; }",
  );
  await page.getByRole("button", { name: "Variables", exact: true }).click();
  const panel = page.locator(".watches");
  await panel.getByRole("checkbox").check();
  await page.locator(".run button").first().click();
  await expect(panel).toContainText("18446744073709551615");
  await expect(panel).toContainText("2.5");
  await panel.getByRole("textbox").fill("x/n");
  await panel.getByRole("textbox").press("Enter");
  await expect(panel).toContainText("Division by zero");
  await page
    .locator(".tab")
    .filter({ hasText: "main.c" })
    .locator("button")
    .first()
    .click();
  await expect(panel.getByRole("checkbox")).not.toBeChecked();
  await expect(panel.locator(".watch-row")).toHaveCount(0);
});

test("watch capture falls back for unsupported sources without running twice", async ({
  page,
}) => {
  await load(
    page,
    "plain.c",
    '#include <stdio.h>\n#define N 5\nint main(void){printf("once=%d",N);return 0;}',
  );
  await page.getByRole("button", { name: "Variables", exact: true }).click();
  await page.locator(".watches").getByRole("checkbox").check();
  await page.locator(".run button").first().click();
  await expect(page.locator(".watches")).toContainText("Capture skipped");
  await expect(page.locator(".console")).toContainText(
    "Process exited with code 0",
  );
  expect(
    (await page.locator(".console").innerText()).match(/once=5/g),
  ).toHaveLength(1);
});

test("ordered watches only capture through the selected cell and preserve results on build failure", async ({
  page,
}) => {
  await load(
    page,
    "ordered-watch.ccnb",
    JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      executionMode: "top-to-bottom",
      cells: ["int n=3;", "n+=5;", "n=100;", "invalid @;"].map((source) => ({
        kind: "code",
        source,
      })),
    }),
  );
  await page.getByRole("button", { name: "Variables", exact: true }).click();
  const panel = page.locator(".watches");
  await panel.getByRole("checkbox").check();
  await page.locator(".play-cell").nth(1).click();
  await expect(panel.locator(".current")).toHaveText("8");
  await page.locator(".play-cell").last().click();
  await expect(page.locator(".problems")).toContainText("cell-4.c");
  await expect(panel.locator(".current")).toHaveText("8");
  await page.locator(".play-cell").first().click();
  await expect(panel.locator(".current")).toHaveText("3");
  await expect(panel.locator(".before")).toContainText("8");
});

test("watch arithmetic is distinct from unsigned C and skipped captures stay visibly old", async ({
  page,
}) => {
  const code =
    "int main(void){unsigned int u=0; unsigned int value=u-1; return 0;}";
  await load(page, "unsigned.c", code);
  await page.getByRole("button", { name: "Variables", exact: true }).click();
  const panel = page.locator(".watches");
  const input = panel.getByRole("textbox");
  await input.fill("u - 1");
  await input.press("Enter");
  await page.keyboard.press("F8");
  const watch = panel.locator(".watch-row").filter({ hasText: "u - 1" });
  const variable = panel.locator(".watch-row").filter({ hasText: "value" });
  await expect(variable.locator(".current")).toHaveText("4294967295");
  await expect(variable).toContainText("Variable");
  await expect(watch).toContainText("Simplified arithmetic");
  await expect(watch.locator(".current")).toHaveText("-1");
  await expect(panel).toContainText("unsigned wraparound");
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText("#define N 1\n");
  await page.keyboard.press("F8");
  await expect(panel.locator("p[role=status]")).toContainText(
    "Capture skipped",
  );
  await expect(page.locator(".console")).toContainText("exited with code 0");
  await expect(variable).toContainText("Previous");
  await expect(watch).toContainText("Previous");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("F8");
  await expect(panel).toContainText("Last successful capture · 2");
  await expect(variable).not.toContainText("Previous");
});

test("code menu targets the clicked cell, lists bound references and previews only the chosen data", async ({
  page,
}) => {
  await load(page, "data.ccnb", [
    "int data=2, data_format=3;",
    "data += data_format;",
    "int data=4; data++;",
  ]);
  const editors = page.locator(".cm-content");
  const use = editors.nth(1).locator(".cm-line");
  const menu = page.getByRole("menu", { name: "Code actions" });
  const rightClick = () =>
    use.click({ button: "right", position: { x: 14, y: 8 } });
  await editors.last().click();
  await rightClick();
  await menu.getByRole("menuitem", { name: /Find references/ }).click();
  const refs = page.getByRole("dialog", { name: "Find references" });
  await expect(refs.locator("li")).toHaveCount(2);
  await refs.getByRole("button", { name: /Cell 1/ }).click();
  await expect(editors.first()).toBeFocused();
  await rightClick();
  await menu.getByRole("menuitem", { name: /Go to definition/ }).click();
  await expect(editors.first()).toBeFocused();
  await rightClick();
  await menu.getByRole("menuitem", { name: /Rename symbol/ }).click();
  const modal = page.getByRole("dialog", { name: "Rename symbol" });
  await expect(modal.getByRole("textbox")).toHaveValue("data");
  await expect(modal).toContainText("2 occurrences");
  await modal.getByRole("textbox").fill("count");
  await page.keyboard.press("Enter");
  await expect(editors).toHaveText([
    "int count=2, data_format=3;",
    "count += data_format;",
    "int data=4; data++;",
  ]);
});

test("C file menu supports keyboard navigation, disables rename on numbers and respects loop scope", async ({
  page,
}) => {
  await load(
    page,
    "loop.c",
    "int f(int data){\nfor(int data=0;data<2;data++){\ndata++;\n}\nreturn data;\n}",
  );
  const editor = page.locator(".cm-content");
  const menu = page.getByRole("menu", { name: "Code actions" });
  const rename = menu.getByRole("menuitem", { name: /Rename symbol/ });
  await editor.getByText("2", { exact: true }).click({ button: "right" });
  await expect(rename).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  await editor
    .locator(".cm-line")
    .nth(2)
    .click({ button: "right", position: { x: 14, y: 8 } });
  await expect(rename).toBeEnabled();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+F10");
  await expect(rename).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: /Go to definition/ }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+F12");
  await expect(page.getByRole("dialog").locator("li")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await editor
    .locator(".cm-line")
    .nth(2)
    .click({ button: "right", position: { x: 14, y: 8 } });
  await rename.click();
  await page.getByRole("dialog").getByRole("textbox").fill("i");
  await page.keyboard.press("Enter");
  await expect(editor.locator(".cm-line")).toHaveText([
    "int f(int data){",
    "for(int i=0;i<2;i++){",
    "i++;",
    "}",
    "return data;",
    "}",
  ]);
});

test("code menu preserves selections and leaves the native menu available with Shift", async ({
  page,
}) => {
  await load(page, "select.h", "int data;");
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+a");
  const line = editor.locator(".cm-line");
  await line.click({ button: "right" });
  const menu = page.getByRole("menu", { name: "Code actions" });
  await expect(menu.getByRole("menuitem", { name: /Cut/ })).toBeEnabled();
  await menu.getByRole("menuitem", { name: /Toggle comment/ }).click();
  await expect(editor).toHaveText("// int data;");
  await line.click({ button: "right", modifiers: ["Shift"] });
  await expect(menu).toHaveCount(0);
});
