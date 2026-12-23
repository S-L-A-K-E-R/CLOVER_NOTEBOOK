import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { FakeGitHub } from "./fakeGitHub";
import { keysOnly } from "./keysOnly";

const main = "int main(void) { return 0; }\n";
const status = (page: Page) => page.getByTitle("Sync with GitHub");
const editor = (page: Page) => page.locator(".cm-content").first();
const file = (page: Page, name: string) =>
  page.locator(".file-row").filter({ hasText: name });

async function serve(context: BrowserContext, github: FakeGitHub) {
  await context.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "Authorization, Content-Type",
      "access-control-allow-methods": "GET, POST, PATCH, PUT",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    try {
      const answer = await github.fetch(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
        body: request.postData() ?? undefined,
      });
      await route.fulfill({
        status: answer.status,
        headers: { ...cors, "content-type": "application/json" },
        body: Buffer.from(await answer.arrayBuffer()),
      });
    } catch {
      await route.abort("internetdisconnected");
    }
  });
}
async function open(context: BrowserContext, github: FakeGitHub) {
  await keysOnly(context);
  await serve(context, github);
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  return page;
}
async function connect(page: Page, github: FakeGitHub) {
  await status(page).click();
  await page.getByLabel("Key", { exact: true }).fill(github.token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Up to date");
  await page.keyboard.press("Escape");
}
async function syncNow(page: Page) {
  await status(page).click();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByRole("dialog")).toContainText("Up to date");
  await page.keyboard.press("Escape");
}
async function write(page: Page, name: string, text: string) {
  await file(page, name).locator(".file-name").click();
  await editor(page).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text);
}

test("two devices share their code and keep both versions of a conflict", async ({
  browser,
}) => {
  const github = new FakeGitHub();
  const phone = await open(await browser.newContext(), github);
  await write(phone, "main.c", main);
  await connect(phone, github);
  expect(github.list()["My workspace/main.c"]).toBe(main);

  // Changes are sent without asking.
  await write(phone, "utils.h", "#define FROM_PHONE 1\n");
  await expect
    .poll(() => github.list()["My workspace/utils.h"], { timeout: 20_000 })
    .toBe("#define FROM_PHONE 1\n");

  const laptop = await open(await browser.newContext(), github);
  await connect(laptop, github);
  await file(laptop, "utils.h").locator(".file-name").click();
  await expect(editor(laptop)).toContainText("FROM_PHONE");

  await write(phone, "main.c", "// phone\n" + main);
  await syncNow(phone);
  await write(laptop, "main.c", "// laptop\n" + main);
  await syncNow(laptop);
  await expect(editor(laptop)).toContainText("// laptop");
  await file(laptop, "main-github.c").locator(".file-name").click();
  await expect(editor(laptop)).toContainText("// phone");
  await status(laptop).click();
  await expect(laptop.getByRole("dialog")).toContainText(
    "main.c · GitHub’s version is main-github.c",
  );

  // Everything is still there after a reload, and so is the connection.
  await laptop.keyboard.press("Escape");
  await expect(laptop.getByText("Saved locally")).toBeVisible();
  await laptop.reload();
  await expect(status(laptop)).toHaveText("Synced");
  await expect(file(laptop, "main-github.c")).toBeVisible();
});

test("receiving a change keeps the caret where the user is typing", async ({
  context,
}) => {
  const github = new FakeGitHub();
  const page = await open(context, github);
  await write(page, "main.c", "int a;\nint b;\n");
  await connect(page, github);
  await editor(page).click();
  await page.keyboard.press("Control+End");
  await github.edit({
    "My workspace/main.c": "// note\nint a;\nint b;\n",
  });
  await syncNow(page);
  await expect(editor(page)).toContainText("// note");
  await editor(page).focus();
  await page.keyboard.insertText("int c;");
  await expect(editor(page)).toHaveText("// noteint a;int b;int c;");
});

test("other workspaces arrive and stay in sync after switching", async ({
  browser,
}) => {
  const github = new FakeGitHub();
  const first = await open(await browser.newContext(), github);
  await write(first, "main.c", main);
  await connect(first, github);
  await github.edit({
    "Two/.clover.json": JSON.stringify({
      format: "clover-workspace",
      version: 1,
      id: "two",
      name: "Two",
      folders: [],
    }),
    "Two/main.c": "// second\n",
  });
  await syncNow(first);
  await first.keyboard.press("Control+k");
  await first.getByPlaceholder("Type a filename").fill("Switch workspace");
  await first.keyboard.press("Enter");
  await first.getByRole("button", { name: /^Two/ }).click();
  await write(first, "main.c", "// second, edited\n");
  await syncNow(first);
  expect(github.list()["Two/main.c"]).toBe("// second, edited\n");
  expect(github.list()["My workspace/main.c"]).toBe(main);
});

test("explains a wrong key, a lost connection and disconnecting", async ({
  context,
}) => {
  const github = new FakeGitHub();
  const page = await open(context, github);
  expect(github.requests).toEqual([]);
  await status(page).click();
  await page.getByLabel("Key", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("does not accept");
  github.isPrivate = false;
  await page.getByLabel("Key", { exact: true }).fill(github.token);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("is public");
  github.isPrivate = true;
  await page.keyboard.press("Escape");

  await connect(page, github);
  github.online = false;
  await status(page).click();
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByRole("dialog")).toContainText("You’re offline");
  await expect(status(page)).toHaveText("Offline");

  // A second tab must not compete with this one.
  const second = await context.newPage();
  await second.goto("./");
  await expect(status(second)).toHaveText("Sync paused");
  await second.close();

  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByLabel("Key", { exact: true })).toBeVisible();
  await page.reload();
  await expect(status(page)).toHaveText("GitHub");
});

test("files that are not text arrive, even in place of an open text file", async ({
  context,
}) => {
  const github = new FakeGitHub();
  const page = await open(context, github);
  await write(page, "main.c", main);
  await connect(page, github);
  await file(page, "utils.h").locator(".file-name").click();
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]);
  await github.edit({
    "My workspace/logo.png": bytes,
    "My workspace/utils.h": bytes,
  });
  await syncNow(page);
  await expect(page.getByRole("region", { name: "utils.h" })).toBeVisible();
  await file(page, "logo.png").locator(".file-name").click();
  await expect(page.getByRole("region", { name: "logo.png" })).toBeVisible();
  // Looking at them sends nothing back.
  const { head } = github;
  await syncNow(page);
  expect(github.head).toBe(head);
});
