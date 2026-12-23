import { expect, test, type Page } from "@playwright/test";
import { FakeGitHub } from "./fakeGitHub";
import { keysOnly } from "./keysOnly";

const main = "int main(void) { return 0; }\n";
const editor = (page: Page) => page.locator(".cm-content").first();
const file = (page: Page, name: string) =>
  page.locator(".file-row").filter({ hasText: name });
const rail = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("button", { name, exact: true });

// Several repositories that the same key opens, if `token` is the same.
async function start(page: Page, ...repositories: FakeGitHub[]) {
  await keysOnly(page);
  const github = /^https:\/\/(api\.github|raw\.githubusercontent)\.com\//;
  await page.route(github, async (route) => {
    const request = route.request();
    const headers = await request.allHeaders();
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "Authorization, Content-Type",
      "access-control-allow-methods": "GET, POST, PATCH, PUT",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const url = request.url();
    const named = repositories.filter(({ path }) => url.includes(path));
    const candidates = named.length ? named : repositories;
    const github =
      candidates.find(
        ({ token }) => headers.authorization === "Bearer " + token,
      ) ?? candidates[0];
    const answer = await github.fetch(url, {
      method: request.method(),
      headers,
      body: request.postData() ?? undefined,
    });
    await route.fulfill({
      status: answer.status,
      headers: { ...cors, "content-type": "application/json" },
      body: Buffer.from(await answer.arrayBuffer()),
    });
  });
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
}
async function engine() {
  const github = new FakeGitHub();
  github.path = "ada/engine";
  github.id = 8;
  await github.edit({ "README.md": "# Engine\n", "src/main.c": main });
  return github;
}
async function openDialog(page: Page) {
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Open GitHub repository…" }).click();
  return page.getByRole("dialog", { name: "Open GitHub repository" });
}
async function addKey(page: Page, token: string) {
  const dialog = page.getByRole("dialog", { name: "Open GitHub repository" });
  await dialog.getByLabel("Key", { exact: true }).fill(token);
  await dialog.getByRole("button", { name: "Add key", exact: true }).click();
}
async function write(page: Page, text: string) {
  await editor(page).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text);
}

test("open a repository, edit it and commit", async ({ page }) => {
  const github = await engine();
  await start(page, github);
  const dialog = await openDialog(page);
  await dialog.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, "wrong");
  await expect(dialog.getByRole("alert")).toContainText("does not accept");
  await addKey(page, github.token);
  await dialog.getByRole("button", { name: /^ada\/engine/ }).click();
  await expect(dialog).toBeHidden();
  await expect(editor(page)).toContainText("int main(void)");

  await write(page, "// edited\n" + main);
  await page.getByTitle("Changes to commit").click();
  const changed = page.getByRole("list", { name: "Changed files" });
  await expect(changed.getByRole("button")).toHaveCount(1);
  await expect(changed).toContainText("main.c");
  const commit = page.getByRole("button", { name: "Commit 1 file to main" });
  await expect(commit).toBeDisabled();
  await page.getByLabel("Commit message").fill("Explain main");
  // Uncommitted work and what it is based on survive a reload together.
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await rail(page, "Commit").click();
  await expect(changed).toContainText("main.c");
  await page.getByLabel("Commit message").fill("Explain main");
  await page.getByLabel("Commit message").press("Control+Enter");
  await expect(
    page.getByText("No changes since the last commit."),
  ).toBeVisible();
  expect(github.list()["src/main.c"]).toBe("// edited\n" + main);
  // Elsewhere this shortcut runs the program.
  await expect(page.getByText("Process exited")).toBeHidden();

  // Someone else saves first.
  await github.edit({ "README.md": "# Their engine\n" });
  await write(page, "// again\n" + main);
  await page.getByLabel("Commit message").fill("Edit again");
  await commit.click();
  await expect(page.getByRole("alert")).toContainText("README.md");
  expect(github.list()["src/main.c"]).toBe("// edited\n" + main);
  await expect(editor(page)).toContainText("// again");

  // The new version opens next to this one, and this one is still there.
  const again = await openDialog(page);
  await again.getByRole("button", { name: /^ada\/engine/ }).click();
  await again.getByRole("button", { name: "Open a new copy" }).click();
  await expect(again).toBeHidden();
  await expect(editor(page)).toContainText("// edited");
  await openDialog(page);
  await again.getByRole("button", { name: /^ada\/engine/ }).click();
  await expect(again.getByRole("button", { name: /^Go to/ })).toBeVisible();
});

test("a repository is left out of sync, and a second key can save it", async ({
  page,
}) => {
  const workspaces = new FakeGitHub();
  const readable = await engine();
  readable.token = workspaces.token;
  readable.canWrite = false;
  await start(page, workspaces, readable);
  await page.getByTitle("Sync with GitHub").click();
  await page.getByLabel("Key", { exact: true }).fill(workspaces.token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Up to date");
  await page.keyboard.press("Escape");

  // The key for sync opens it too, but may not save it.
  const dialog = await openDialog(page);
  await dialog.getByLabel("Find a repository").fill("ada/engine");
  await dialog.getByRole("button", { name: /ada\/engine/ }).click();
  await expect(file(page, "README.md")).toBeVisible();
  await write(page, "// mine\n" + main);
  await rail(page, "Commit").click();
  await page.getByLabel("Commit message").fill("Try");
  await page.getByRole("button", { name: "Commit 1 file to main" }).click();
  await expect(page.getByRole("alert")).toContainText("can't save");
  // Another key may save. Clover finds the one that fits.
  readable.token = "github_pat_engine";
  readable.canWrite = true;
  await openDialog(page);
  await dialog.getByRole("button", { name: "Add another key" }).click();
  await addKey(page, readable.token);
  await expect(dialog.getByLabel("Find a repository")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Commit 1 file to main" }).click();
  await expect(
    page.getByText("No changes since the last commit."),
  ).toBeVisible();
  expect(readable.list()["src/main.c"]).toBe("// mine\n" + main);

  // Sync still handles the other workspace, and only that one.
  await expect
    .poll(() =>
      Object.keys(workspaces.list()).map((path) => path.split("/")[0]),
    )
    .toContain("My workspace");
  const names = Object.keys(workspaces.list()).join("\n");
  expect(names).not.toContain("engine");
});

test("a public repository opens from its link, and commits need a key", async ({
  page,
}) => {
  const github = await engine();
  await start(page, github);
  const dialog = await openDialog(page);
  const link = dialog.getByLabel("Find a repository");
  await link.fill("https://github.com/ada/engine/blob/main/src/main.c");
  await link.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("no public repository");
  github.isPrivate = false;
  await dialog
    .getByRole("button", { name: "Open ada/engine Default branch" })
    .click();
  await expect(dialog).toBeHidden();
  await expect(editor(page)).toContainText("int main(void)");

  await write(page, "// mine\n" + main);
  await rail(page, "Commit").click();
  await page.getByLabel("Commit message").fill("Try");
  await page.getByLabel("Commit message").press("Control+Enter");
  await expect(page.getByRole("alert")).toContainText("Add a GitHub key");
  await page.getByRole("button", { name: "Connect GitHub" }).click();
  await dialog.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, github.token);
  await expect(dialog.getByRole("button", { name: /^ada/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Commit 1 file to main" }).click();
  await expect(
    page.getByText("No changes since the last commit."),
  ).toBeVisible();
  expect(github.list()["src/main.c"]).toBe("// mine\n" + main);
});

test("get changes from GitHub and solve a conflict in the editor", async ({
  page,
}) => {
  const github = await engine();
  const code = (first: string, last: string) =>
    `int a = ${first};\nint b = 2;\nint c = 3;\nint d = ${last};\n`;
  await github.edit({ "src/main.c": code("1", "4") });
  await start(page, github);
  const dialog = await openDialog(page);
  await dialog.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, github.token);
  await dialog.getByRole("button", { name: /^ada\/engine/ }).click();
  await expect(dialog).toBeHidden();
  await rail(page, "Commit").click();
  const get = page.getByRole("button", { name: "Get changes" });
  await get.click();
  await expect(page.getByText("already have the newest")).toBeVisible();

  // Different lines of one file are combined.
  await write(page, code("10", "4"));
  await github.edit({ "src/main.c": code("1", "40") });
  await page.getByLabel("Commit message").fill("Mine");
  const commit = page.getByRole("button", { name: "Commit 1 file to main" });
  await commit.click();
  await expect(page.getByRole("alert")).toContainText("Get the changes first");
  await get.click();
  await expect(editor(page)).toContainText("int d = 40;");
  await expect(editor(page)).toContainText("int a = 10;");
  await expect(page.getByRole("alert")).toBeHidden();
  await commit.click();
  await expect(page.getByText("No changes since")).toBeVisible();
  expect(github.list()["src/main.c"]).toBe(code("10", "40"));
  await rail(page, "History").click();
  await expect(
    page.getByRole("complementary").getByText("Received main.c"),
  ).toBeVisible();
  await rail(page, "Commit").click();

  // The same line needs a choice, which survives a reload.
  await write(page, code("11", "40"));
  await github.edit({ "src/main.c": code("12", "40") });
  await get.click();
  const conflicts = page.getByRole("list", { name: "Files with conflicts" });
  await expect(conflicts).toContainText("main.c");
  await page.getByLabel("Commit message").fill("Solved");
  await expect(commit).toBeDisabled();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await rail(page, "Commit").click();
  await conflicts.getByRole("button").click();
  await page.getByRole("button", { name: "Keep GitHub’s" }).click();
  await expect(conflicts).toBeHidden();
  await expect(editor(page)).not.toContainText("End of conflict");
  await expect(editor(page)).toContainText("int a = 12;");
  await page.keyboard.press("Control+z");
  await expect(conflicts).toBeVisible();
  await page.getByRole("button", { name: "Keep both" }).click();
  await page.getByLabel("Commit message").fill("Solved");
  await commit.click();
  await expect(page.getByText("No changes since")).toBeVisible();
  expect(github.list()["src/main.c"]).toBe("int a = 11;\n" + code("12", "40"));
});
