import { expect, test, type Locator, type Page } from "@playwright/test";
import { FakeGitHub } from "./fakeGitHub";
import { keysOnly } from "./keysOnly";
import { openExamples } from "./examples";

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
  await openExamples(page);
}
async function engine() {
  const github = new FakeGitHub();
  github.path = "ada/engine";
  github.id = 8;
  await github.edit({ "README.md": "# Engine\n", "src/main.c": main });
  return github;
}
async function openPanel(page: Page) {
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Open GitHub repository…" }).click();
  await expect(page.locator(".github-panel :focus")).toBeVisible();
  return page.locator(".github-panel");
}
async function openLink(panel: Locator, link: string) {
  const field = panel.getByLabel("Open a public repository by link");
  if (!(await field.isVisible()))
    await panel.getByRole("button", { name: "Advanced options" }).click();
  await field.fill(link);
  await field.press("Enter");
}
const section = (page: Page, name: "In Clover" | "On GitHub") =>
  page.getByRole("region", { name });
async function choose(page: Page, repository: string, action: string) {
  await page.getByRole("button", { name: "Options for " + repository }).click();
  await page.getByRole("menuitem", { name: action }).click();
}
async function addKey(page: Page, token: string) {
  const dialog = page.getByRole("dialog", { name: "Add a GitHub key" });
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
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, "wrong");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "does not accept",
  );
  await addKey(page, github.token);
  await panel.getByRole("button", { name: /^engine/ }).click();
  await expect(panel).toBeHidden();
  await expect(editor(page)).toContainText("int main(void)");

  await write(page, "// edited\n" + main);
  await page.getByTitle("Changes to commit").click();
  const changed = page.getByRole("list", { name: "Changed files" });
  await expect(changed.getByRole("button")).toHaveCount(1);
  await expect(changed).toContainText("main.c");
  const commit = page.getByRole("button", { name: "Commit 1 file to main" });
  await expect(commit).toBeDisabled();
  await page.getByLabel("Commit title").fill("Explain main");
  // Uncommitted work and what it is based on survive a reload together.
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await rail(page, "Commit").click();
  await expect(changed).toContainText("main.c");
  // Enter goes on to the description instead of committing.
  await page.getByLabel("Commit title").fill("Explain main");
  await page.getByLabel("Commit title").press("Enter");
  const description = page.getByLabel("Commit description");
  await expect(description).toBeFocused();
  await description.fill("It returns 0.\nNothing else.");
  await description.press("Control+Enter");
  await expect(
    page.getByText("No changes since the last commit."),
  ).toBeVisible();
  expect(github.list()["src/main.c"]).toBe("// edited\n" + main);
  expect(github.messages.at(-1)).toBe(
    "Explain main\n\nIt returns 0.\nNothing else.",
  );
  await expect(description).toHaveValue("");
  // Elsewhere this shortcut runs the program.
  await expect(page.getByText("Process exited")).toBeHidden();

  // Someone else saves first.
  await github.edit({ "README.md": "# Their engine\n" });
  await write(page, "// again\n" + main);
  await page.getByLabel("Commit title").fill("Edit again");
  await commit.click();
  await expect(page.getByRole("alert")).toContainText("README.md");
  expect(github.list()["src/main.c"]).toBe("// edited\n" + main);
  await expect(editor(page)).toContainText("// again");

  // The new version opens next to this one, and this one is still there.
  await rail(page, "GitHub").click();
  await choose(page, "engine", "Open a new copy");
  await expect(panel).toBeHidden();
  await expect(editor(page)).toContainText("// edited");
  await rail(page, "GitHub").click();
  const opened = section(page, "In Clover");
  await expect(opened.locator(".file-row")).toHaveCount(2);
  await opened.getByRole("button", { name: /^engine .*1 change/ }).click();
  await expect(editor(page)).toContainText("// again");
});

test("the panel lists every repository and removes one from Clover", async ({
  page,
}) => {
  const github = await engine();
  await start(page, github);
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, github.token);
  const others = section(page, "On GitHub");
  const opened = section(page, "In Clover");
  // Listing downloads nothing.
  await expect(others.getByRole("button", { name: /^engine/ })).toBeVisible();
  await expect(opened).toBeHidden();
  expect(github.requests.join()).not.toContain("git/");
  await panel.getByLabel("Find a repository").fill("eng");
  await panel.getByLabel("Find a repository").press("Enter");
  await expect(file(page, "README.md")).toBeVisible();

  // Work that is not on GitHub is named before it goes.
  await write(page, "// mine\n" + main);
  await rail(page, "GitHub").click();
  await expect(opened.getByText("1 change")).toBeVisible();
  await expect(others).toContainText("All your repositories are in Clover");
  await choose(page, "engine", "Remove from Clover…");
  const dialog = page.getByRole("dialog", { name: "Remove engine" });
  await expect(dialog).toContainText("1 change is not committed");
  await expect(dialog.getByRole("listitem")).toHaveText("src/main.c");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(opened.getByText("1 change")).toBeVisible();

  // The workspace from before comes back, with the panel still open.
  await choose(page, "engine", "Remove from Clover…");
  await dialog.getByRole("button", { name: "Remove and lose changes" }).click();
  await expect(opened).toBeHidden();
  await expect(others.getByRole("button", { name: /^engine/ })).toBeVisible();
  await expect(page.locator(".tab", { hasText: "main.c" })).toBeVisible();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await rail(page, "GitHub").click();
  await expect(others.getByRole("button", { name: /^engine/ })).toBeVisible();
  await expect(opened).toBeHidden();
  expect(github.list()["src/main.c"]).toBe(main);

  // One that is not on screen goes without leaving the current workspace.
  await others.getByRole("button", { name: /^engine/ }).click();
  await expect(file(page, "README.md")).toBeVisible();
  await page.getByRole("button", { name: "Switch workspace" }).click();
  await page.getByRole("button", { name: /^My workspace/ }).click();
  await rail(page, "GitHub").click();
  await choose(page, "engine", "Remove from Clover…");
  await expect(dialog).not.toContainText("not committed");
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Removed engine from Clover")).toBeVisible();
  await expect(opened).toBeHidden();
});

test("opening can be cancelled, and never interrupts a running program", async ({
  page,
}) => {
  const github = await engine();
  await start(page, github);
  // Holds the download until the test lets it go.
  let release = () => {};
  const hold = () => {
    const held = new Promise<void>((resolve) => (release = resolve));
    const answer = github.fetch;
    github.fetch = async (url, init) => {
      if (url.includes("git/blobs")) await held;
      return answer(url, init);
    };
  };
  hold();
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, github.token);
  const row = section(page, "On GitHub").getByRole("button", {
    name: /^engine/,
  });
  await row.click();
  await expect(panel.getByText("Opening ada/engine")).toBeVisible();
  const files = panel.getByRole("progressbar", { name: "Files downloaded" });
  await expect(files).toHaveAttribute("aria-valuetext", "0 of 2 files");
  await expect(files).toContainText("[0/2]");
  const picture = await files.getAttribute("data-design");
  await expect(row).toBeDisabled();
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(panel.getByText("Opening ada/engine")).toBeHidden();
  await expect(row).toBeEnabled();
  release();

  hold();
  await page.locator(".tab", { hasText: "main.c" }).click();
  await write(
    page,
    "#include <stdio.h>\nint main(void) { return getchar(); }\n",
  );
  await row.click();
  await expect(files).toContainText("[0/2]");
  // Every download shows another picture.
  expect(await files.getAttribute("data-design")).not.toBe(picture);
  await page.keyboard.press("F8");
  await expect(page.getByLabel("Program input")).toBeVisible({
    timeout: 60_000,
  });
  release();
  await expect(page.getByText("engine is ready under GitHub")).toBeVisible();
  await expect(section(page, "In Clover")).toContainText("engine");
  await expect(editor(page)).toContainText("getchar");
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
  const panel = await openPanel(page);
  await openLink(panel, "ada/engine");
  await expect(file(page, "README.md")).toBeVisible();
  await write(page, "// mine\n" + main);
  await rail(page, "Commit").click();
  await page.getByLabel("Commit title").fill("Try");
  await page.getByRole("button", { name: "Commit 1 file to main" }).click();
  await expect(page.getByRole("alert")).toContainText("can't save");
  // Another key may save. Clover finds the one that fits.
  readable.token = "github_pat_engine";
  readable.canWrite = true;
  await openPanel(page);
  await panel.getByRole("button", { name: "Advanced options" }).click();
  await panel.getByRole("button", { name: "Add another key" }).click();
  await addKey(page, readable.token);
  await expect(panel.getByLabel("Find a repository")).toBeVisible();
  await rail(page, "Commit").click();
  await page.getByLabel("Commit title").fill("Try");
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
  const panel = await openPanel(page);
  await openLink(panel, "https://github.com/ada/engine/blob/main/src/main.c");
  await expect(panel.getByRole("alert")).toContainText("no public repository");
  github.isPrivate = false;
  await expect(panel).toContainText("Clover opens the default branch.");
  await panel.getByRole("button", { name: "Open", exact: true }).click();
  await expect(panel).toBeHidden();
  await expect(editor(page)).toContainText("int main(void)");

  await write(page, "// mine\n" + main);
  await rail(page, "Commit").click();
  await page.getByLabel("Commit title").fill("Try");
  await page.getByLabel("Commit title").press("Control+Enter");
  await expect(page.getByRole("alert")).toContainText("Add a GitHub key");
  await page.getByRole("button", { name: "Connect GitHub" }).click();
  await panel.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, github.token);
  await expect(section(page, "On GitHub")).toContainText(
    "All your repositories",
  );
  await rail(page, "Commit").click();
  await page.getByLabel("Commit title").fill("Try");
  await page.getByRole("button", { name: "Commit 1 file to main" }).click();
  await expect(
    page.getByText("No changes since the last commit."),
  ).toBeVisible();
  expect(github.list()["src/main.c"]).toBe("// mine\n" + main);
});

test("a file that fails to download stops the opening", async ({ page }) => {
  const github = await engine();
  github.isPrivate = false;
  await github.edit(
    Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`src/part${i}.c`, `int p${i};\n`]),
    ),
  );
  await start(page, github);
  let answerOthers = () => {};
  const failureShown = new Promise<void>((done) => (answerOthers = done));
  const answered: Promise<void>[] = [];
  const files = /raw\.githubusercontent\.com/;
  await page.route(files, async (route) => {
    if (route.request().url().endsWith("/part19.c")) return route.abort();
    const answer = failureShown.then(() => route.fallback());
    answered.push(answer);
    await answer;
  });
  const panel = await openPanel(page);
  await openLink(panel, "ada/engine");
  await expect(panel.getByRole("alert")).toContainText("can't be reached");
  // The downloads that had already started arrive after the failure.
  const late = page.waitForEvent("requestfinished");
  answerOthers();
  await late;
  await Promise.all(answered);
  await page.waitForLoadState("networkidle");
  await expect(panel.getByText(/Opening ada\/engine/)).toBeHidden();
  expect(answered.length).toBeLessThan(10);

  await page.unroute(files);
  await panel.getByRole("button", { name: "Open", exact: true }).click();
  await expect(editor(page)).toContainText("int main(void)");
});

test("a second click in the status bar closes what the first one opened", async ({
  page,
}) => {
  const github = await engine();
  github.isPrivate = false;
  await start(page, github);
  const panel = await openPanel(page);
  await openLink(panel, "ada/engine");
  await expect(editor(page)).toContainText("int main(void)");
  const branch = page.getByTitle("Changes to commit");
  const message = page.getByLabel("Commit title");
  const sidebar = page.getByRole("complementary");
  await branch.click();
  await expect(message).toBeVisible();
  await branch.click();
  await expect(sidebar).toBeHidden();
  // The same from another panel.
  await rail(page, "GitHub").click();
  await expect(panel).toBeVisible();
  await branch.click();
  await expect(panel).toBeHidden();
  await expect(message).toBeVisible();
  await branch.click();
  await expect(sidebar).toBeHidden();

  const problems = page.locator("footer").getByTitle("Problems");
  const terminal = page.locator(".terminal");
  await problems.click();
  await expect(terminal).toBeVisible();
  await problems.click();
  await expect(terminal).toBeHidden();
});

test("get changes from GitHub and solve a conflict in the editor", async ({
  page,
}) => {
  const github = await engine();
  const code = (first: string, last: string) =>
    `int a = ${first};\nint b = 2;\nint c = 3;\nint d = ${last};\n`;
  await github.edit({ "src/main.c": code("1", "4") });
  await start(page, github);
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, github.token);
  await panel.getByRole("button", { name: /^engine/ }).click();
  await expect(panel).toBeHidden();
  await rail(page, "Commit").click();
  const get = page.getByRole("button", { name: "Get changes" });
  await get.click();
  await expect(page.getByText("already have the newest")).toBeVisible();

  // Different lines of one file are combined.
  await write(page, code("10", "4"));
  await github.edit({ "src/main.c": code("1", "40") });
  const message = page.getByLabel("Commit title");
  await message.fill("Mine");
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
  await page.getByLabel("Commit title").fill("Solved");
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
  await page.getByLabel("Commit title").fill("Solved");
  await commit.click();
  await expect(page.getByText("No changes since")).toBeVisible();
  expect(github.list()["src/main.c"]).toBe("int a = 11;\n" + code("12", "40"));
});

test("create a branch, and switch without losing uncommitted work", async ({
  page,
}) => {
  const github = await engine();
  await github.edit({ "README.md": "# Faster engine\n" }, "faster");
  await start(page, github);
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "Add a key" }).click();
  await addKey(page, github.token);
  await panel.getByRole("button", { name: /^engine/ }).click();
  await expect(editor(page)).toContainText("int main(void)");
  await rail(page, "Commit").click();
  const branch = (name: string) =>
    page.getByRole("button", { name: "Branch " + name, exact: true });
  const branches = page.getByRole("group", { name: "Branches" });
  const pick = async (from: string, to: string) => {
    await branch(from).click();
    await branches.getByTitle(to, { exact: true }).click();
  };

  // Without changes, the files are replaced at once.
  await pick("main", "faster");
  await expect(branch("faster")).toBeVisible();
  await expect(branches).toBeHidden();
  await expect(page.locator("footer")).toContainText("faster");

  // A new branch takes the uncommitted work along.
  await write(page, "// tuned\n" + main);
  await branch("faster").click();
  await page.getByRole("button", { name: "New branch…" }).click();
  const create = page.getByRole("dialog", { name: "New branch" });
  await expect(create).toContainText("Your uncommitted change comes along.");
  const name = create.getByLabel("Name");
  await expect(name).toHaveValue("my-branch");
  await name.fill("faster");
  await name.press("Enter");
  await expect(create.getByRole("alert")).toContainText("already a branch");
  await name.fill("tune main");
  await expect(create).toContainText("Created as tune-main");
  await name.press("Enter");
  await expect(create).toBeHidden();
  await page.getByLabel("Commit title").fill("Tune main");
  await page
    .getByRole("button", { name: "Commit 1 file to tune-main" })
    .click();
  await expect(
    page.getByText("No changes since the last commit."),
  ).toBeVisible();
  expect(github.list("tune-main")["src/main.c"]).toBe("// tuned\n" + main);
  expect(github.list("faster")["src/main.c"]).toBe(main);

  // Leave uncommitted work on its branch.
  await write(page, "// not done\n" + main);
  await expect(page.getByRole("list", { name: "Changed files" })).toContainText(
    "main.c",
  );
  await pick("tune-main", "main");
  const ask = page.getByRole("dialog", { name: "Switch to main" });
  await expect(ask.getByRole("listitem")).toHaveText("src/main.c");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(branch("tune-main")).toBeVisible();
  await pick("tune-main", "main");
  await ask.getByRole("button", { name: "Leave on tune-main" }).click();
  await expect(branch("main")).toBeVisible();
  await expect(editor(page)).not.toContainText("//");
  await expect(
    page.getByText("No changes since the last commit."),
  ).toBeVisible();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await rail(page, "Commit").click();
  await pick("main", "tune-main");
  await expect(branch("tune-main")).toBeVisible();
  await expect(editor(page)).toContainText("// not done");

  // Bring it along to a branch that is not in Clover yet.
  await pick("tune-main", "faster");
  await page.getByRole("button", { name: "Bring to faster" }).click();
  await expect(branch("faster")).toBeVisible();
  await expect(editor(page)).toContainText("// not done");
  await expect(
    page.getByRole("button", { name: "Commit 1 file to faster" }),
  ).toBeVisible();
  await rail(page, "GitHub").click();
  await expect(section(page, "In Clover")).toContainText("ada · main");
  await expect(section(page, "In Clover")).toContainText("ada · faster");
});
