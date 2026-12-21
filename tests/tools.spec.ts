import { test, expect, type Page } from "@playwright/test";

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
  await page.goto("./");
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
    await messages.evaluate((node) => getComputedStyle(node, "::after").content),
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
    "int main(void) { int unused = 42; return 0; }",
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

test("parameter names require Alt and a caret or pointer inside a call", async ({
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
  await page.keyboard.down("Alt");
  await expect(hints).toHaveText(["left:", "right:"]);
  await page.keyboard.up("Alt");
  await expect(hints).toHaveCount(0);
  await page.keyboard.press("Control+Home");
  await page.keyboard.down("Alt");
  await expect(hints).toHaveCount(0);
  await editor.getByText("12", { exact: true }).hover();
  await expect(hints).toHaveCount(2);
  await page.keyboard.up("Alt");
  await expect(hints).toHaveCount(0);
  await expect(editor).toContainText("sum(12, 34)");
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
