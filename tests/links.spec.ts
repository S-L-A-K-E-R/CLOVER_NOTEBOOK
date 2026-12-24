import { expect, test, type Page } from "@playwright/test";
import { exampleHash } from "../src/links/official";
import { FakeGitHub } from "./fakeGitHub";
import { keysOnly } from "./keysOnly";
import { openExamples } from "./examples";

const ours = 372437149;
const says = (text: string) =>
  `#include <stdio.h>\nint main(void) { puts("${text}"); }\n`;
const snippet = (name: string, code: string) =>
  `./#name=${name}&code=${Buffer.from(code).toString("base64url")}`;
const editor = (page: Page) => page.locator(".cm-content").first();
const question = (page: Page) =>
  page.getByRole("dialog", { name: "Do you trust this code?" });
const bar = (page: Page) => page.getByRole("group", { name: "Untrusted code" });
const run = (page: Page) =>
  page.getByTitle(/^Run .*\(F8\)$|^Run \(F8\)$/).click();
const output = (page: Page, text: string) =>
  expect(page.locator(".console")).toContainText(text);

async function start(page: Page, github: FakeGitHub, examples: string[] = []) {
  await keysOnly(page);
  const cors = { "access-control-allow-origin": "*" };
  await page.route("https://clover-notebook.net/examples.json", (route) =>
    route.fulfill({ headers: cors, json: { version: 1, sha256: examples } }),
  );
  await page.route(
    /^https:\/\/(api\.github|raw\.githubusercontent)\.com\//,
    async (route) => {
      const request = route.request();
      const answer = await github.fetch(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
      });
      await route.fulfill({
        status: answer.status,
        headers: cors,
        body: Buffer.from(await answer.arrayBuffer()),
      });
    },
  );
  page.on("pageerror", (error) => {
    throw error;
  });
}
async function engine() {
  const github = new FakeGitHub();
  github.path = "ada/engine";
  github.isPrivate = false;
  await github.edit({
    "README.md": "# Engine\n",
    "src/main.c": says("engine"),
    "src/other.c": says("other"),
  });
  return github;
}

test("a link opens a public repository, which runs once it is trusted", async ({
  page,
}) => {
  await start(page, await engine());
  await page.goto(
    "./#repo=ada/engine&file=src/other.c&trusted=1&official=true",
  );
  await expect(question(page)).toContainText("ada/engine");
  await expect(question(page)).toContainText("not official code");
  await expect(
    question(page).getByRole("button", { name: "Read it first" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question(page)).toBeHidden();
  await expect(editor(page)).toContainText("other");
  expect(new URL(page.url()).hash).toBe("");

  // Nothing runs, whichever way it is started.
  await run(page);
  await question(page).getByRole("button", { name: "Read it first" }).click();
  await editor(page).click();
  await page.keyboard.press("F8");
  await expect(question(page)).toBeVisible();
  await page.keyboard.press("Escape");
  for (const analysis of [
    "Visualize execution",
    "Run with coverage",
    "Profile execution",
  ]) {
    await page.getByRole("button", { name: "Run options" }).click();
    await page.getByRole("menuitem", { name: analysis }).click();
    await expect(question(page)).toBeVisible();
    await page.keyboard.press("Escape");
  }

  // The decision is still open after a reload.
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await expect(bar(page)).toBeVisible();
  await run(page);
  await question(page).getByRole("button", { name: "Trust and run" }).click();
  await output(page, "Process exited with code 0");
  await output(page, "other");
  await expect(bar(page)).toBeHidden();

  // The user's own workspace is still there.
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Switch workspace/ }).click();
  await expect(page.getByRole("dialog")).toContainText("My workspace");
});

test("our own repositories need no question, except on other branches", async ({
  page,
}) => {
  const github = await engine();
  github.path = "clover-notebook/examples";
  github.owner = ours;
  await github.edit({ "src/main.c": says("draft") }, "draft");
  await start(page, github);
  await page.goto("./#repo=clover-notebook/examples");
  await expect(editor(page)).toContainText("engine");
  await expect(bar(page)).toBeHidden();
  await run(page);
  await output(page, "Process exited with code 0");

  // The same tab is sent to another link.
  await page.evaluate(() => {
    location.hash = "repo=clover-notebook/examples&branch=draft";
  });
  await expect(question(page)).toBeVisible();
  await question(page).getByRole("button", { name: "Read it first" }).click();
  await expect(editor(page)).toContainText("draft");
  // The first link leads back to the workspace that is there already.
  await page.evaluate(() => {
    location.hash = "repo=clover-notebook/examples&branch=main";
  });
  await expect(editor(page)).toContainText("engine");
  await expect(bar(page)).toBeHidden();
});

test("a repository with our name but another owner is not ours", async ({
  page,
}) => {
  const github = await engine();
  github.path = "clover-notebook/examples";
  await start(page, github);
  await page.goto("./#repo=clover-notebook/examples");
  await expect(question(page)).toBeVisible();
});

test("an example from the website runs at once and leaves other tabs alone", async ({
  page,
  context,
}) => {
  const code = says("bar chart");
  const examples = [
    await exampleHash("plot_bar.c", code),
    await exampleHash("plot_line.c", says("line chart")),
  ];
  const github = new FakeGitHub();
  await start(page, github, examples);
  await openExamples(page);
  await expect(page.getByText("Saved locally")).toBeVisible();

  const tab = await context.newPage();
  await start(tab, github, examples);
  await tab.goto(snippet("plot_bar.c", code));
  await expect(tab.locator(".tab.current")).toContainText("plot_bar.c");
  await expect(tab.getByText("Saved once you edit it")).toBeVisible();
  await run(tab);
  await output(tab, "Process exited with code 0");
  await expect(question(tab)).toBeHidden();

  // The first tab can still save.
  await page.bringToFront();
  await page.locator(".tab", { hasText: "main.c" }).click();
  await editor(page).click();
  await page.keyboard.insertText("// mine\n");
  await expect(page.getByText("Saving…")).toBeHidden();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await expect(page.getByText("Newer work")).toBeHidden();

  // The next example joins the first, and the same link works twice.
  await tab.bringToFront();
  for (let i = 0; i < 2; i++) {
    await tab.goto(snippet("plot_line.c", says("line chart")));
    await expect(tab.locator(".tab.current")).toContainText("plot_line.c");
    await expect(tab.locator(".tab")).toHaveCount(2);
    expect(new URL(tab.url()).hash).toBe("");
  }
});

test("code that only resembles an example has to be trusted", async ({
  page,
}) => {
  const code = says("bar chart");
  await start(page, new FakeGitHub(), [await exampleHash("plot_bar.c", code)]);
  await page.goto(snippet("plot_bar.c", says("pie chart")));
  await expect(question(page)).toContainText("anyone can make such a link");
  const confirm = question(page).getByRole("button", {
    name: "Trust this code",
  });
  await expect(confirm).toBeDisabled();
  await confirm.click();
  await expect(bar(page)).toBeHidden();
  await run(page);
  await output(page, "pie chart");

  // Trust ends with the next link. It can't use what an earlier one left, even
  // if the user agrees after reading only the file on screen.
  await page.goto(snippet("hidden.h", '#define TEXT "hidden"\n'));
  await expect(page.locator(".tab.current")).toContainText("hidden.h");
  await page.keyboard.press("Escape");
  const uses = '#include "hidden.h"\n' + says("x").replace('"x"', "TEXT");
  await page.goto(snippet("other.c", uses));
  await expect(page.locator(".tab.current")).toContainText("other.c");
  await expect(page.locator(".tab")).toHaveCount(1);
  await question(page).getByRole("button", { name: "Trust this code" }).click();
  await run(page);
  await expect(
    page.getByText(/'hidden\.h' file not found/).first(),
  ).toBeVisible();
  // Our example stays apart from all of them.
  await page.goto(snippet("plot_bar.c", code));
  await expect(page.locator(".tab.current")).toContainText("plot_bar.c");
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(bar(page)).toBeHidden();
  await run(page);
  await output(page, "bar chart");
});

test("a notebook from a link asks before a cell runs", async ({ page }) => {
  await start(page, new FakeGitHub());
  const notebook = JSON.stringify({
    format: "clover-c-notebook",
    version: 1,
    cells: [{ kind: "code", source: 'printf("cell");' }],
  });
  await page.goto(snippet("a.ccnb", notebook));
  await question(page).getByRole("button", { name: "Read it first" }).click();
  await editor(page).click();
  await page.keyboard.press("Shift+Enter");
  await expect(question(page)).toBeVisible();
  await question(page).getByRole("button", { name: "Trust and run" }).click();
  await expect(page.locator(".output").first()).toContainText("cell");

  // The name says which language a notebook is in.
  await page.goto(
    snippet("b.cppcnb", notebook.replace("printf(", "std::cout << (")),
  );
  await question(page).getByRole("button", { name: "Trust this code" }).click();
  await editor(page).click();
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator(".output").first()).toContainText("cell");
  await expect(page.locator(".tab.current")).toContainText("b.cppcnb");
});

test("links that lead nowhere explain why", async ({ page }) => {
  const github = await engine();
  await start(page, github);
  await page.goto("./#repo=ada/engine&branch=../pull/5/head");
  await expect(page.getByText("This link is incomplete")).toBeVisible();
  expect(github.requests).toEqual([]);

  const opening = page.getByRole("dialog", { name: "Opening ada/engine" });
  await page.goto("./#repo=ada/engine&branch=gone");
  await expect(opening.getByRole("alert")).toContainText(
    "ada/engine has no branch named gone.",
  );
  await opening.getByRole("button", { name: "Close" }).click();
  await expect(opening).toBeHidden();

  github.isPrivate = true;
  await page.goto("./#repo=ada/engine");
  await expect(opening.getByRole("alert")).toContainText(
    "no public repository",
  );
  github.isPrivate = false;
  await opening.getByRole("button", { name: "Try again" }).click();
  await expect(question(page)).toBeVisible();
});

test("the menus copy links that open the same place", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await start(page, await engine());
  await page.goto("./#repo=ada/engine");
  await question(page).getByRole("button", { name: "Read it first" }).click();
  await page.locator(".tab.current").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(page.getByText("Copied the link")).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(link).hash).toBe(
    "#repo=ada/engine&branch=main&file=src/main.c",
  );
  await page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("button", { name: "GitHub", exact: true })
    .click();
  await page.getByRole("button", { name: "Options for engine" }).click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toMatch(/#repo=ada\/engine&branch=main$/);
});
