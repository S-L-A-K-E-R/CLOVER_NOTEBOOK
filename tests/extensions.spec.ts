import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { openExamples } from "./examples";

function openPanel(page: Page) {
  return page.getByRole("button", { name: "Extensions", exact: true }).click();
}

async function load(page: Page, name: string, source: string) {
  await page.getByLabel("Local extension").setInputFiles({
    name,
    mimeType: "text/javascript",
    buffer: Buffer.from(source),
  });
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await openExamples(page);
  await openPanel(page);
});

test("download, load and run the example offline, preview a notebook edit and undo it", async ({
  page,
  context,
}) => {
  const panel = page.locator(".extensions");
  const download = page.waitForEvent("download");
  await panel.getByText("Download example").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("comment-lines.js");
  await context.setOffline(true);
  await load(
    page,
    file.suggestedFilename(),
    await readFile(await file.path(), "utf8"),
  );
  const run = panel.getByText("Run extension");
  await expect(run).toBeVisible();
  await expect(panel.getByRole("status")).toHaveCount(0);
  await run.click();
  await expect(panel.getByRole("status")).toContainText(
    "signals.ccnb · cell 2 has 9",
  );
  const cell = page.locator(".cm-content").last();
  await cell.click();
  await page.keyboard.press("Control+a");
  const original = await cell.innerText();
  await run.click();
  await expect(panel.locator("pre")).toContainText("// ");
  expect(await cell.innerText()).toBe(original);
  await panel.getByText("Replace selection").click();
  await expect(cell).toContainText("// ");
  await page.keyboard.press("Control+z");
  expect(await cell.innerText()).toBe(original);
});

test("modules stay in the tab, operate on main.c and cannot overwrite a stale selection", async ({
  page,
}) => {
  await load(
    page,
    "header.mjs",
    'export function run(ctx) {return {insert:"// " + ctx.fileName + "\\n"}}',
  );
  await page.getByRole("button", { name: "Explorer", exact: true }).click();
  await page
    .locator(".tab")
    .filter({ hasText: "main.c" })
    .locator("button")
    .first()
    .click();
  await page.keyboard.press("Control+k");
  await page
    .locator(".commands")
    .getByText("Extensions", { exact: true })
    .click();
  const run = page.getByText("Run extension");
  await run.click();
  const apply = page.getByText("Insert at cursor");
  await expect(apply).toBeVisible();
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await apply.click();
  await expect(page.getByRole("alert")).toContainText("changed");
  await expect(editor).not.toContainText("// main.c");
  await run.click();
  await apply.click();
  await expect(editor).toContainText("// main.c");
  await page.getByLabel("Remove header.mjs").click();
  await expect(run).toHaveCount(0);
  await load(page, "header.mjs", "throw Error('must not auto-run')");
  await expect(run).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.reload();
  await openPanel(page);
  await expect(run).toHaveCount(0);
});

test("bad modules and timeouts leave the panel usable and dispose the sandbox", async ({
  page,
}) => {
  const panel = page.locator(".extensions");
  const alert = panel.getByRole("alert");
  await load(page, "invalid.txt", "hello");
  await expect(alert).toContainText("256 KiB");
  for (const [source, error] of [
    ["export const unrelated = 1", "Export a run"],
    ["export function run() { return {insert: 2} }", "Return a short message"],
    ["export function run() { while (true) {} }", "timed out"],
  ]) {
    await load(page, "bad.js", source);
    await panel.getByText("Run extension").click();
    await expect(alert).toContainText(error);
    await expect(page.locator("iframe")).toHaveCount(0);
    await panel.getByLabel("Remove bad.js").click();
  }
  await load(
    page,
    "safe.js",
    'export function run() {return {message:"<b>hi</b>"}}',
  );
  await panel.getByText("Run extension").click();
  await expect(panel.getByRole("status")).toHaveText("<b>hi</b>");
  await expect(panel.locator("b")).toHaveCount(0);
});

test("only the chosen module runs in an opaque worker without editor DOM, workspace storage or fetch", async ({
  page,
}) => {
  await load(page, "first.js", "throw Error('unexpected run')");
  await load(
    page,
    "second.js",
    `
    export async function run({source, cell}) {
      if (typeof document !== "undefined" || self.origin !== "null") throw Error("wrong origin");
      try { indexedDB.open("clover"); return {message:"storage"}; } catch {}
      try { await fetch("${new URL("icons/favicon.svg", page.url())}", {mode:"no-cors"}); return {message:"network"}; } catch {}
      return {message: cell.kind + " " + source.split("\\n")[0]};
    }`,
  );
  await page
    .locator(".extension-item")
    .filter({ hasText: "second.js" })
    .getByText("Run extension")
    .click();
  await expect(page.locator(".extension-result")).toHaveText(
    "code #include <math.h>",
    { timeout: 5000 },
  );
});

test("mobile users can remove a running module and reload a revised copy", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 770 });
  await expect(page.locator(".extensions")).toHaveCount(0);
  await openPanel(page);
  await load(
    page,
    "demo.js",
    "export async function run() { await new Promise(() => {}); }",
  );
  await page.getByText("Run extension").click();
  await expect(page.locator("iframe")).toHaveCount(1);
  await page.getByLabel("Remove demo.js").click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await load(
    page,
    "demo.js",
    'export function run() {return {insert:"/* new */"}}',
  );
  await page.getByText("Run extension").click();
  await page.getByText("Insert at cursor").click();
  await expect(page.locator(".extensions")).toHaveCount(0);
  await expect(page.locator(".cm-content").first()).toContainText("/* new */");
});
