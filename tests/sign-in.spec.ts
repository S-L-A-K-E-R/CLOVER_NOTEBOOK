import { expect, test, type Page } from "@playwright/test";
import { FakeGitHub } from "./fakeGitHub";
import { FakeSignIn } from "./fakeSignIn";
import { keysOnly } from "./keysOnly";

const main = "int main(void) { return 0; }\n";
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "Authorization, Content-Type",
  "access-control-allow-methods": "GET, POST, PATCH, PUT",
};

async function start(page: Page, signIn: FakeSignIn) {
  const { github } = signIn;
  await page.addInitScript((setup) => {
    Object.assign(globalThis, { cloverSignIn: setup });
  }, signIn.setup);
  const answerWith = (
    pattern: string,
    answer: (url: string, init: RequestInit) => Promise<Response>,
  ) =>
    page.route(pattern, async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers: cors });
      const response = await answer(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
        body: request.postData() ?? undefined,
      });
      await route.fulfill({
        status: response.status,
        headers: { ...cors, "content-type": "application/json" },
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
  await answerWith("https://api.github.com/**", github.fetch);
  await answerWith(signIn.setup.helper, (_, init) => signIn.ask(init));
  const goTo = (address: string) => ({
    status: 200,
    contentType: "text/html",
    body: `<script>location.replace(${JSON.stringify(address)})</script>`,
  });
  await page.route("https://github.com/login/oauth/authorize?**", (route) =>
    route.fulfill(goTo(signIn.approve(route.request().url()))),
  );
  await page.route(
    "https://github.com/apps/clover-test/installations/new",
    (route) => {
      github.installed = true;
      const back = new URL("./?installation_id=5&setup_action=install", home);
      return route.fulfill(goTo(back.href));
    },
  );
  await page.route("https://avatars.githubusercontent.com/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="#a5e" d="M0 0h8v8H0z"/><circle fill="#fff" cx="4" cy="3" r="1.6"/><circle fill="#fff" cx="4" cy="8" r="3"/></svg>',
    }),
  );
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  const home = page.url();
}
async function openRepositories(page: Page) {
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Open GitHub repository…" }).click();
}

test("sign in, choose repositories and open one", async ({ page }) => {
  const github = new FakeGitHub();
  github.path = "ada/engine";
  github.installed = false;
  await github.edit({ "main.c": main });
  await start(page, new FakeSignIn(github));
  const panel = page.locator(".github-panel");
  await openRepositories(page);
  await panel.getByRole("button", { name: "Sign in with GitHub" }).click();

  // Back in the same place, without the code in the address.
  await expect(panel).toContainText("Choose on GitHub which repositories");
  expect(page.url()).not.toContain("?");
  await panel.getByRole("button", { name: "Choose repositories" }).click();
  await panel.getByRole("button", { name: /^engine/ }).click();
  await expect(panel).toBeHidden();
  await expect(page.locator(".cm-content").first()).toContainText("int main");

  // The sign-in lasts, until the user ends it.
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await openRepositories(page);
  await expect(panel.getByRole("button", { name: /^engine/ })).toBeVisible();
  await panel.getByRole("button", { name: "Account options" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(
    panel.getByRole("button", { name: "Sign in with GitHub" }),
  ).toBeVisible();
});

test("the connected account shows with its picture, and can sign out", async ({
  page,
}) => {
  const github = new FakeGitHub();
  await start(page, new FakeSignIn(github));
  const account = page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("button", { name: "GitHub account" });
  const panel = page.locator(".github-panel");
  await openRepositories(page);
  await expect(panel).not.toContainText("Connected as");
  await expect(account).toBeHidden();
  await panel.getByRole("button", { name: "Sign in with GitHub" }).click();
  await expect(panel).toContainText("Connected as" + "ada");
  const picture = panel.locator("img.account-picture");
  await expect(picture).toHaveJSProperty("complete", true);
  expect(
    await picture.evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);

  const menu = page.getByRole("menu");
  const repositories = menu.getByRole("menuitem", {
    name: "Your repositories",
  });
  // The panel shows them already.
  await panel.getByRole("button", { name: "Account options" }).click();
  await expect(menu).toContainText("Connected as" + "ada");
  await expect(repositories).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await account.click();
  await expect(menu).toContainText("Connected as" + "ada");
  await expect(repositories).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "View profile on GitHub" }),
  ).toBeVisible();
  await menu.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(account).toBeHidden();
  await expect(panel).not.toContainText("Connected as");
});

test("create a repository without typing anything", async ({ page }) => {
  const github = new FakeGitHub();
  github.path = "ada/my-project";
  await github.edit({ "main.c": main });
  await start(page, new FakeSignIn(github));
  const panel = page.locator(".github-panel");
  await openRepositories(page);
  await panel.getByRole("button", { name: "Sign in with GitHub" }).click();
  await expect(
    panel.getByRole("button", { name: /^my-project/ }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "New repository" }).click();
  const dialog = page.getByRole("dialog", { name: "New repository" });
  const name = dialog.getByLabel("Name");
  await expect(name).toHaveValue("my-project-2");
  await dialog.getByRole("button", { name: "Create and open" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "my-project-2" }),
  ).toBeVisible();
  expect(github.created).toEqual([
    {
      name: "my-project-2",
      description: "",
      private: true,
      auto_init: true,
      hash_algorithm: "sha1",
    },
  ]);

  // Everything else is there for those who want it.
  await openRepositories(page);
  await panel.getByRole("button", { name: "New repository" }).click();
  await name.fill("my-project-2");
  await dialog.getByRole("button", { name: "Create and open" }).click();
  await expect(dialog.getByRole("alert")).toContainText("already a repository");
  await name.fill("steam engine");
  await expect(dialog).toContainText("Created as steam-engine");
  await dialog.getByLabel("Private").uncheck();
  await dialog.getByRole("button", { name: "Advanced options" }).click();
  await dialog.getByLabel("Description").fill("Pistons in C");
  await dialog.getByLabel("Owner").selectOption("engines");
  // Until the user accepts the permission, GitHub's own page does it.
  github.canCreate = false;
  await dialog.getByRole("button", { name: "Create and open" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "may not create repositories in engines",
  );
  const link = await dialog
    .getByRole("link", { name: "Create it on GitHub" })
    .getAttribute("href");
  expect(Object.fromEntries(new URL(link!).searchParams)).toEqual({
    owner: "engines",
    name: "steam-engine",
    description: "Pistons in C",
    visibility: "public",
  });
  github.canCreate = true;
  await dialog.getByRole("button", { name: "Create and open" }).click();
  await expect(
    page.getByRole("heading", { name: "steam-engine" }),
  ).toBeVisible();
  expect(github.path).toBe("engines/steam-engine");
  expect(github.isPrivate).toBe(false);
});

test("choose what a new repository starts with", async ({ page }) => {
  const github = new FakeGitHub();
  await start(page, new FakeSignIn(github));
  const panel = page.locator(".github-panel");
  const dialog = page.getByRole("dialog", { name: "New repository" });
  const openDialog = async () => {
    await panel.getByRole("button", { name: "New repository" }).click();
    await dialog.getByRole("button", { name: "Advanced options" }).click();
  };
  await openRepositories(page);
  await panel.getByRole("button", { name: "Sign in with GitHub" }).click();
  await openDialog();
  await dialog.getByLabel("Hash").selectOption("sha256");
  await dialog.getByLabel(".gitignore").selectOption("C");
  await dialog.getByLabel("License").selectOption("The Unlicense");
  await dialog.getByRole("button", { name: "Create and open" }).click();
  await expect(dialog).toBeHidden();
  await expect(panel).toBeHidden();
  expect(github.created[0]).toMatchObject({
    auto_init: true,
    gitignore_template: "C",
    license_template: "unlicense",
    hash_algorithm: "sha256",
  });
  expect(github.head).toHaveLength(64);

  // Without any file there would be nothing to open.
  await openRepositories(page);
  await openDialog();
  await dialog.getByLabel("Name").fill("bare");
  await dialog.getByLabel("Add a README").uncheck();
  await dialog.getByRole("button", { name: "Create and open" }).click();
  await expect(dialog).toBeHidden();
  await expect(panel).toBeHidden();
  expect(Object.keys(github.list())).toEqual([".gitattributes"]);

  // One made on github.com is in the list when the user returns.
  await openRepositories(page);
  await openDialog();
  await page
    .context()
    .route("https://github.com/new?**", (route) =>
      route.fulfill({ contentType: "text/html", body: "GitHub" }),
    );
  const opened = page.waitForEvent("popup");
  await dialog.getByRole("link", { name: "Create it on GitHub" }).click();
  await (await opened).close();
  await expect(dialog).toBeHidden();
  github.path = "ada/from-github";
  github.id++;
  await page.evaluate(() => dispatchEvent(new Event("focus")));
  await expect(
    panel.getByRole("button", { name: /^from-github/ }),
  ).toBeVisible();
});

test("sync with a sign-in, and sign in again when it ends", async ({
  page,
}) => {
  const github = new FakeGitHub();
  const signIn = new FakeSignIn(github);
  await start(page, signIn);
  const dialog = page.getByRole("dialog", { name: "Sync with GitHub" });
  const status = page.getByTitle("Sync with GitHub");
  await status.click();
  await dialog.getByRole("button", { name: "Sign in with GitHub" }).click();
  await dialog.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(dialog).toContainText("Up to date");
  expect(Object.keys(github.list())).toContain("My workspace/main.c");

  // The user removed Clover from their GitHub account.
  signIn.revoked = true;
  github.token = "none";
  await page.reload();
  await status.click();
  await expect(dialog).toContainText("Your GitHub sign-in has ended");
  signIn.revoked = false;
  await dialog.getByRole("button", { name: "Sign in with GitHub" }).click();
  await expect(dialog).toContainText("Up to date");

  // Signing out also ends the sync that depends on it.
  await page.keyboard.press("Escape");
  await openRepositories(page);
  await page.getByRole("button", { name: "Account options" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await status.click();
  await expect(
    dialog.getByRole("button", { name: "Sign in with GitHub" }),
  ).toBeVisible();
});

test("a sign-in that nobody started here is refused", async ({ page }) => {
  await start(page, new FakeSignIn(new FakeGitHub()));
  await page.goto("./?code=stolen&state=made-up");
  await expect(page.getByText("The sign-in did not finish")).toBeVisible();
  expect(page.url()).not.toContain("?");
});

test("without a published setup there are only keys", async ({ page }) => {
  await keysOnly(page);
  await page.goto("./");
  await openRepositories(page);
  await expect(page.getByRole("button", { name: "Add a key" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with GitHub" }),
  ).toBeHidden();
});

test("the published site signs in with Clover's own GitHub app", async ({
  page,
}) => {
  await page.route("https://github.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "GitHub" }),
  );
  await page.goto("./");
  await openRepositories(page);
  await page.getByRole("button", { name: "Sign in with GitHub" }).click();
  await page.waitForURL("https://github.com/login/oauth/authorize?**");
  const asked = new URL(page.url()).searchParams;
  expect(asked.get("client_id")).toBe("Iv23liIUYR1vMo8GryI5");
  expect(asked.get("state")).toBeTruthy();
  expect(asked.get("code_challenge_method")).toBe("S256");
});
