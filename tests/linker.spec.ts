import { test, expect } from "@playwright/test";
test("missing helpers are linked by themselves, and two mains can be resolved without deleting any files", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles(
    Object.entries({
      "sum.h": "int sum(int,int);",
      "sum.c": "int sum(int a,int b){return a+b;}",
      "solve.c":
        '#include "sum.h"\n#include <stdio.h>\nint main(void){printf("total=%d",sum(3,4));return 0;}',
    }).map(([name, value]) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(value),
    })),
  );
  await expect(page.locator(".tab.current")).toContainText("solve.c");
  await page.keyboard.press("F8");
  const problems = page.locator(".problems");
  const terminal = page.locator(".console");
  await expect(terminal).toContainText("Linked automatically · solve.c, sum.c");
  await expect(terminal).toContainText("total=7");
  await terminal.getByRole("button", { name: "Choose source files" }).click();
  await expect(
    problems.getByRole("checkbox", { name: "sum.c", exact: true }),
  ).toBeChecked();
  await page.getByLabel("Settings", { exact: true }).click();
  await page.locator(".pref-tabs").getByText("Compiler").click();
  await page.getByLabel(/Link all source files/).check();
  await page.getByText("Done", { exact: true }).click();
  await page.keyboard.press("F8");
  await expect(problems).toContainText("Multiple main functions");
  await expect(problems.locator(".error")).toHaveCount(1);
  await expect(problems.locator(".format-hint")).toContainText("main.c");
  await expect(problems.locator(".format-hint")).toContainText("solve.c");
  await problems.getByText("Original linker output").click();
  await expect(problems.locator("pre")).toContainText("__original_main");
  await expect(
    problems.getByRole("checkbox", { name: /main.c · also/ }),
  ).not.toBeChecked();
  await problems.getByRole("button", { name: "Use selection" }).click();
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("total=7");
  await expect(page.locator(".file-row")).toHaveCount(6);
  await page.locator(".term-tabs").getByText("Problems").click();
  await page.getByText("Reset file selection").click();
  await page.keyboard.press("F8");
  await expect(problems).toContainText("Multiple main functions");
});

test("Run finds files that need other files, and stops when it would have to guess", async ({
  page,
}) => {
  await page.goto("./");
  const add = (files: Record<string, string>) =>
    page.locator('input[type="file"]').setInputFiles(
      Object.entries(files).map(([name, value]) => ({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(value),
      })),
    );
  await add({
    // Broken, but nothing needs it.
    "draft.c": "int unfinished(",
    "log.c": "int lines = 0;\nvoid count_line(void) { lines++; }",
    "print.c":
      '#include <stdio.h>\nvoid count_line(void);\nvoid show(int n) { printf("n=%d\\n", n); count_line(); }',
    "app.c":
      '#include <stdio.h>\nextern int lines;\nvoid show(int);\nint main(void) { show(5); printf("lines=%d\\n", lines); return 0; }',
  });
  await expect(page.locator(".tab.current")).toContainText("app.c");
  await page.keyboard.press("F8");
  const terminal = page.locator(".console");
  await expect(terminal).toContainText("lines=1");
  await expect(terminal).toContainText(/automatically · app\.c, .*log\.c/);
  await expect(terminal).not.toContainText("draft.c");
  await expect(terminal).not.toContainText("undefined symbol");

  const replace = async (source: string) => {
    await page.locator(".cm-content").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(source);
    await page.keyboard.press("F8");
  };
  // The program now defines what a file was added for.
  await replace(
    '#include <stdio.h>\nvoid show(int n) { printf("own=%d\\n", n); }\nint main(void) { show(6); return 0; }',
  );
  await expect(terminal).toContainText("own=6");
  await expect(terminal).not.toContainText("Linked automatically");

  await add({ "second.c": "void show(int n) {}" });
  await page.locator(".tab").getByText("app.c").click();
  await replace("void show(int);\nint main(void) { show(7); return 0; }");
  await expect(page.locator(".problems")).toContainText(
    /Possible definition in .*print\.c.*second\.c|Possible definition in .*second\.c.*print\.c/,
  );
});
