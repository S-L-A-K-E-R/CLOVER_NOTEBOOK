import { expect, test, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const tab = (page: Page, name: string) =>
  page.locator(".tab:not(.leaving)").filter({ hasText: name });
// The file icon can put a letter in front of the name.
const endings = (names: string[]) =>
  names.map((name) => new RegExp(name.replace(".", "\\.") + "$"));
const expectTabs = (page: Page, names: string[]) =>
  expect(page.locator(".tab:not(.leaving) > button:first-child")).toHaveText(
    endings(names),
  );
const expectSelected = (page: Page, names: string[]) =>
  expect(page.locator(".tab.selected > button:first-child")).toHaveText(
    endings(names),
  );

// Tabs still glide after a move, so one grabbed too early is not the one meant.
const settled = (page: Page) =>
  expect
    .poll(() =>
      page
        .locator(".tabs")
        .evaluate((tabs) => tabs.getAnimations({ subtree: true }).length),
    )
    .toBe(0);

// Playwright reports a drag over an element only from the second movement on it.
async function dragTab(
  page: Page,
  from: string,
  to: string,
  side: "left" | "right",
) {
  await settled(page);
  await tab(page, from).locator("button").first().hover();
  await page.mouse.down();
  const box = (await tab(page, to).boundingBox())!;
  const x = side === "left" ? box.x + 4 : box.x + box.width - 4;
  await page.mouse.move(x, box.y + box.height / 2, { steps: 6 });
  await page.mouse.move(x, box.y + box.height / 2 + 1);
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await openExamples(page);
  await page.locator('input[type="file"]').setInputFiles(
    ["d.c", "a.c", "c.c", "b.c"].map((name) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(`// ${name}\n`),
    })),
  );
  await expect(tab(page, "b.c")).toBeVisible();
  for (const name of ["signals.ccnb", "main.c"])
    await page.getByRole("button", { name: "Close " + name }).click();
  await expectTabs(page, ["d.c", "a.c", "c.c", "b.c"]);
});

test("drag a tab to a new place, which is kept after a reload", async ({
  page,
}) => {
  await tab(page, "a.c").locator("button").first().click();
  await dragTab(page, "b.c", "d.c", "left");
  await expect(tab(page, "d.c")).toHaveClass(/drop-before/);
  await expect(tab(page, "b.c")).toHaveClass(/dragged/);
  await page.mouse.up();
  await expectTabs(page, ["b.c", "d.c", "a.c", "c.c"]);
  await expect(page.locator(".drop-before, .drop-after, .dragged")).toHaveCount(
    0,
  );
  // Moving a tab does not open its file.
  await expect(page.locator(".tab.current")).toContainText("a.c");

  await dragTab(page, "b.c", "c.c", "right");
  await expect(tab(page, "c.c")).toHaveClass(/drop-after/);
  await page.mouse.up();
  await expectTabs(page, ["d.c", "a.c", "c.c", "b.c"]);

  // The empty part of the bar is the end.
  await settled(page);
  await tab(page, "d.c").locator("button").first().hover();
  await page.mouse.down();
  const bar = (await page.locator(".tabline .fill").boundingBox())!;
  await page.mouse.move(bar.x + bar.width / 2, bar.y, { steps: 6 });
  await page.mouse.move(bar.x + bar.width / 2, bar.y + 1);
  await page.mouse.up();
  await expectTabs(page, ["a.c", "c.c", "b.c", "d.c"]);

  await expect(page.locator(".saved")).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expectTabs(page, ["a.c", "c.c", "b.c", "d.c"]);
});

test("a tab dropped outside the bar stays where it was", async ({ page }) => {
  await settled(page);
  await tab(page, "d.c").locator("button").first().hover();
  await page.mouse.down();
  const editor = (await page.locator(".cm-content").first().boundingBox())!;
  await page.mouse.move(editor.x + 40, editor.y + 5, { steps: 6 });
  await page.mouse.move(editor.x + 40, editor.y + 6);
  await page.mouse.up();
  await expectTabs(page, ["d.c", "a.c", "c.c", "b.c"]);
  await expect(page.locator(".cm-content").first()).toHaveText(/^\/\/ \w\.c$/);
});

test("select tabs with Ctrl and Shift and move them together", async ({
  page,
}) => {
  const name = (file: string) => tab(page, file).locator("button").first();
  await name("d.c").click();
  // The open file is the first one picked, and stays open.
  await name("c.c").click({ modifiers: ["Control"] });
  await expectSelected(page, ["d.c", "c.c"]);
  await expect(page.locator(".tab.current")).toContainText("d.c");

  // Still holding Ctrl while dragging moves the tabs too.
  await page.keyboard.down("Control");
  await dragTab(page, "c.c", "b.c", "right");
  await page.mouse.up();
  await page.keyboard.up("Control");
  await expectTabs(page, ["a.c", "b.c", "d.c", "c.c"]);

  await page.keyboard.press("Escape");
  await expectSelected(page, []);
  await name("a.c").click();
  await name("d.c").click({ modifiers: ["Shift"] });
  await expectSelected(page, ["a.c", "b.c", "d.c"]);
  await name("b.c").click({ modifiers: ["Shift"] });
  await expectSelected(page, ["a.c", "b.c"]);
  await name("b.c").click({ button: "right" });
  await expect(
    page.getByRole("menuitem", { name: "Delete selected" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await name("a.c").click();
  await name("b.c").click({ modifiers: ["Shift"] });
  await page.locator(".cm-content").first().click();
  await expectSelected(page, []);
});

test("close tabs from their right-click menu and keep their files", async ({
  page,
}) => {
  const name = (file: string) => tab(page, file).locator("button").first();
  const item = (label: string) =>
    page.getByRole("menuitem", { name: label, exact: true });
  await name("d.c").click();
  await name("c.c").click({ modifiers: ["Control"] });
  await name("c.c").click({ button: "right" });
  await expect(item("Open selected")).toHaveCount(0);
  await item("Close selected tabs").click();
  await expectTabs(page, ["a.c", "b.c"]);
  await expectSelected(page, []);

  // A tab outside the selection closes alone, and the open file stays open.
  await name("a.c").click();
  await name("b.c").click({ button: "right" });
  await item("Close tab").click();
  await expectTabs(page, ["a.c"]);
  await expect(page.locator(".tab.current")).toContainText("a.c");

  const rows = page.locator(".file-row .file-name");
  await expect(rows).toHaveText(
    endings(["a.c", "b.c", "c.c", "d.c", "main.c", "signals.ccnb", "utils.h"]),
  );
  // The Explorer's menu is about files, so it offers no tab to close.
  await rows.filter({ hasText: "b.c" }).click({ button: "right" });
  await expect(item("Open")).toBeVisible();
  await expect(item("Close tab")).toHaveCount(0);
});

test("move the focused tab with the keyboard", async ({ page }) => {
  const button = tab(page, "a.c").locator("button").first();
  await button.click();
  await button.focus();
  await page.keyboard.press("Control+Shift+ArrowRight");
  await expectTabs(page, ["d.c", "c.c", "a.c", "b.c"]);
  await expect(button).toBeFocused();
  await page.keyboard.press("Control+Shift+ArrowLeft");
  await page.keyboard.press("Control+Shift+ArrowLeft");
  await expectTabs(page, ["a.c", "d.c", "c.c", "b.c"]);
});

test("the Explorer sorts files by name whatever the order of the tabs", async ({
  page,
}) => {
  await expect(page.locator(".file-row .file-name")).toHaveText(
    endings(["a.c", "b.c", "c.c", "d.c", "main.c", "signals.ccnb", "utils.h"]),
  );
});
