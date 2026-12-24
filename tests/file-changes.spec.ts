import { expect, test, type Page } from "@playwright/test";
import { skipSetup } from "./examples";
import { FakeGitHub } from "./fakeGitHub";
import { keysOnly } from "./keysOnly";

const editor = (page: Page) => page.locator(".cm-content").first();
const added = (page: Page) => page.locator(".cm-line-added");
const edited = (page: Page) => page.locator(".cm-line-edited");
const removed = (page: Page) => page.locator(".cm-deletedLine");
const bar = (page: Page) => page.getByRole("group", { name: "Changes" });
const changed = (page: Page, name: string) =>
  page
    .getByRole("list", { name: "Changed files" })
    .getByRole("button", { name });
const explorerFile = (page: Page, name: string) =>
  page.locator(".file-row").filter({ hasText: name });
const rail = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("button", { name, exact: true });

const lines = (...text: string[]) => text.join("\n") + "\n";
const code = lines("int a = 1;", "int b = 2;", "int c = 3;", "int d = 4;");
const notebook = (...sources: string[]) =>
  JSON.stringify({
    format: "clover-c-notebook",
    version: 1,
    cells: sources.map((source) => ({ kind: "code", source })),
  });

// Opens a public repository from its link.
async function open(page: Page, files: Record<string, string | Uint8Array>) {
  const github = new FakeGitHub();
  github.path = "ada/engine";
  github.isPrivate = false;
  await github.edit(files);
  await keysOnly(page);
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.route(
    /^https:\/\/(api\.github|raw\.githubusercontent)\.com\//,
    async (route) => {
      const answer = await github
        .fetch(route.request().url())
        .catch(() => null);
      if (!answer) return route.abort();
      await route.fulfill({
        status: answer.status,
        headers: { "access-control-allow-origin": "*" },
        body: Buffer.from(await answer.arrayBuffer()),
      });
    },
  );
  await page.goto("./");
  await rail(page, "GitHub").click();
  await page.getByRole("button", { name: "Advanced options" }).click();
  const link = page.getByLabel("Open a public repository by link");
  await link.fill("ada/engine");
  await link.press("Enter");
  await expect(explorerFile(page, "main.c")).toBeVisible();
  return github;
}
async function write(page: Page, text: string) {
  await editor(page).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text);
}

test("a click in the Commit panel shows new, changed and removed lines", async ({
  page,
}) => {
  await open(page, { "main.c": code, "other.c": "int other;\n" });
  await explorerFile(page, "main.c").click();
  await write(page, lines("int a = 1;", "int b = 20;", "int d = 4;", "int e;"));
  await rail(page, "Commit").click();
  await expect(bar(page)).toBeHidden();
  await changed(page, "main.c").click();

  await expect(bar(page)).toContainText("Since the last commit");
  for (const count of ["1 line added", "1 line changed", "1 line removed"])
    await expect(bar(page)).toContainText(count);
  await expect(added(page)).toHaveText("int e;");
  // b changed and c, right below it, is gone: one change with both old lines.
  await expect(edited(page)).toHaveText("int b = 20;");
  await expect(removed(page)).toHaveText(["int b = 2;", "int c = 3;"]);
  await expect(page.locator(".cm-line-edited .cm-changedText")).toHaveText("0");

  // The arrows go around, and typing keeps the colors up to date.
  await page.getByRole("button", { name: "Next change" }).click();
  await page.keyboard.press("Home");
  await page.keyboard.type("x");
  await expect(added(page)).toHaveText("xint e;");
  await page.getByRole("button", { name: "Next change" }).click();
  await page.keyboard.type("y");
  await expect(edited(page)).toHaveText("yint b = 20;");
  await page.getByRole("button", { name: "Previous change" }).click();
  await page.keyboard.type("z");
  await expect(added(page)).toContainText("z");

  // Other files are not affected, and the view is still there afterwards.
  await rail(page, "Explorer").click();
  await explorerFile(page, "other.c").click();
  await expect(editor(page)).toContainText("int other;");
  await expect(bar(page)).toBeHidden();
  await explorerFile(page, "main.c").click();
  await expect(edited(page)).toHaveText("yint b = 20;");

  await page.getByRole("button", { name: "Hide changes" }).click();
  await expect(bar(page)).toBeHidden();
  await expect(edited(page)).toHaveCount(0);
  await expect(removed(page)).toHaveCount(0);
  await expect(editor(page)).toContainText("yint b = 20;");
});

test("new, renamed and deleted files show what a commit does with them", async ({
  page,
}) => {
  await open(page, { "main.c": code, "old.c": "int old;\nint last;\n" });
  await explorerFile(page, "old.c").click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Delete/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Delete/ })
    .click();
  await page.getByRole("button", { name: "New file", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("new.c");
  await dialog.getByRole("textbox").press("Enter");
  await skipSetup(page);
  await write(page, "int fresh;\nint two;");

  await rail(page, "Commit").click();
  await changed(page, "new.c").click();
  await expect(bar(page)).toContainText("New file");
  await expect(bar(page)).toContainText("2 lines added");
  await expect(added(page)).toHaveText(["int fresh;", "int two;"]);
  await expect(removed(page).filter({ visible: true })).toHaveCount(0);

  await changed(page, "old.c").click();
  const window = page.getByRole("dialog", { name: "Deleted: old.c" });
  await expect(window).toContainText("int last;");
  await page.keyboard.press("Escape");
  await expect(window).toBeHidden();
});

test("a notebook shows the cells that changed", async ({ page }) => {
  await open(page, {
    "main.c": code,
    "notes.ccnb": notebook("int a = 1;", "int b = 2;"),
  });
  await explorerFile(page, "notes.ccnb").click();
  await write(page, "int a = 10;");
  await rail(page, "Commit").click();
  await changed(page, "notes.ccnb").click();
  await expect(bar(page)).toContainText("1 line changed");
  await expect(edited(page)).toHaveText("int a = 10;");
  await expect(removed(page)).toHaveText("int a = 1;");
  // A new line right beside a changed one is still green.
  await page.getByRole("button", { name: "Hide changes" }).click();
  await write(page, "int a = 10;\nint more;");
  await changed(page, "notes.ccnb").click();
  await expect(edited(page)).toHaveText("int a = 10;");
  await expect(added(page)).toHaveText("int more;");
  await page.getByRole("button", { name: "Hide changes" }).click();
  await expect(page.locator(".notebook-scroll")).toBeVisible();
  await expect(editor(page)).toHaveText("int a = 10;int more;");
});

test("says why nothing can be shown", async ({ page }) => {
  const github = await open(page, { "main.c": code });
  await explorerFile(page, "main.c").click();
  await write(page, "int changed;\n");
  await rail(page, "Commit").click();
  github.online = false;
  await changed(page, "main.c").click();
  await expect(page.getByText(/Can’t show what changed/)).toBeVisible();
  await expect(editor(page)).toContainText("int changed;");
  github.online = true;
  await changed(page, "main.c").click();
  await expect(edited(page)).toHaveText("int changed;");
});
