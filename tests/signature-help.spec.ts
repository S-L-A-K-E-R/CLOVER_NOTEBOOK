import { test, expect, type Page } from "@playwright/test";
import { openExamples } from "./examples";
async function configure(page: Page, mode: string) {
  await page.keyboard.press("Control+,");
  await page
    .getByRole("combobox", { name: /Function parameters/ })
    .selectOption(mode);
  await page.getByRole("button", { name: "Done", exact: true }).click();
}
test("automatic signature help follows empty and nested calls, variadic arguments and dismissal", async ({
  page,
}) => {
  await openExamples(page);
  await expect(page.locator(".plot canvas")).toBeVisible();
  await configure(page, "Automatic");
  const view = page.locator(".cm-content").first(),
    tip = page.locator(".cm-signature");
  await view.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("#include <stdlib.h>\nvoid *p = realloc");
  await page.keyboard.type("(");
  await expect(tip).toContainText("realloc(void *ptr, size_t size)");
  await expect(tip.locator("strong")).toHaveText("void *ptr");
  await page.keyboard.type("NULL, ");
  await expect(tip.locator("strong")).toHaveText("size_t size");
  await page.keyboard.type("pow(");
  await expect(tip.locator("strong")).toHaveText("double base");
  await page.keyboard.type("2, 3)");
  await expect(tip).toContainText("realloc");
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText('printf("%d,%d", 3, 5');
  await expect(tip.locator("strong")).toHaveText("...");
  await page.keyboard.type(")");
  await expect(tip).toHaveCount(0);
  await expect(view).toHaveText('printf("%d,%d", 3, 5)');
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.reload();
  await expect(page.locator(".cm-content").first()).toBeVisible();
  await page.keyboard.press("Control+,");
  await expect(
    page.getByRole("combobox", { name: /Function parameters/ }),
  ).toHaveValue("Automatic");
});
test("manual help sees declarations across cells and Off suppresses every trigger", async ({
  page,
}) => {
  await openExamples(page);
  await expect(page.locator(".plot canvas")).toBeVisible();
  const cells = [
    {
      kind: "declarations",
      source: "static int sum(int left, int right) {return left+right;}",
    },
    { kind: "code", source: "int answer = sum(20, 22);" },
  ];
  await page.locator('input[type="file"]').setInputFiles({
    name: "help.ccnb",
    mimeType: "text/plain",
    buffer: Buffer.from(
      JSON.stringify({ format: "clover-c-notebook", version: 1, cells }),
    ),
  });
  await expect(page.locator(".tab.current")).toContainText("help.ccnb");
  const editor = page.locator(".cm-content").last();
  const tip = page.locator(".cm-signature");
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(tip).toHaveCount(0);
  await page.keyboard.press("Control+Shift+Space");
  await expect(tip).toContainText("int sum(int left, int right)");
  await expect(tip.locator("strong")).toHaveText("int right");
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
  await configure(page, "Off");
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Control+Shift+Space");
  await page.keyboard.down("Control");
  await editor.getByText("20", { exact: true }).hover();
  await expect(tip).toHaveCount(0);
  await expect(page.locator(".cm-parameter-hint")).toHaveCount(0);
  await page.keyboard.up("Control");
});

test("a library that Clover cannot compile shows its parameters, loaded once a file includes it", async ({
  page,
}) => {
  const lists: string[] = [];
  page.on("request", (request) => {
    const name = /on-demand\/(\w+)-[^/]*\.js$/.exec(request.url())?.[1];
    if (name) lists.push(name);
  });
  await openExamples(page);
  await expect(page.locator(".plot canvas")).toBeVisible();
  const open = async (name: string, source: string) => {
    await page.locator('input[type="file"]').setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(source),
    });
    await expect(page.locator(".tab.current")).toContainText(name);
  };
  const call =
    "static int rsqrt(mpfr_t r, mpfr_t x, mpfr_rnd_t rnd) {\n  return mpfr_rec_sqrt(r, x, rnd);\n}\n";
  const name = page.getByText("mpfr_rec_sqrt", { exact: true });
  const tip = page.locator(".cm-signature");
  await open("without.c", call);
  await name.hover();
  await page.keyboard.down("Control");
  await page.waitForTimeout(500);
  await expect(tip).toHaveCount(0);
  expect(lists).toEqual([]);
  await page.keyboard.up("Control");
  await open("with.c", "#include <math.h>\n#include <mpfr.h>\n" + call);
  await name.hover();
  await page.keyboard.down("Control");
  await expect(tip).toHaveText(
    "int mpfr_rec_sqrt(mpfr_t rop, mpfr_t op, mpfr_rnd_t rnd)",
  );
  await expect(page.locator(".cm-parameter-hint")).toHaveText([
    "rop:",
    "op:",
    "rnd:",
  ]);
  await page.keyboard.up("Control");
  await expect(tip).toHaveCount(0);
  expect(lists.sort()).toEqual(["gmp", "mpfr"]);
});
