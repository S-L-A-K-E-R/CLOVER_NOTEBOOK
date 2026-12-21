import { test, expect } from "@playwright/test";
test("missing helper and two mains can be resolved without deleting any files", async ({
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
  await page.keyboard.press("F5");
  const problems = page.locator(".problems");
  await expect(problems).toContainText("Possible definition in sum.c");
  await expect(
    problems.getByRole("checkbox", { name: "sum.c", exact: true }),
  ).toBeChecked();
  await page.getByLabel("Settings", { exact: true }).click();
  await page.locator(".pref-tabs").getByText("Compiler").click();
  await page.getByLabel(/Link all C files/).check();
  await page.getByText("Done", { exact: true }).click();
  await page.keyboard.press("F5");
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
  await page.keyboard.press("F5");
  await expect(page.locator(".console")).toContainText("total=7");
  await expect(page.locator(".file-row")).toHaveCount(6);
  await page.locator(".term-tabs").getByText("Problems").click();
  await page.getByText("Reset file selection").click();
  await page.keyboard.press("F5");
  await expect(problems).toContainText("Multiple main functions");
});
