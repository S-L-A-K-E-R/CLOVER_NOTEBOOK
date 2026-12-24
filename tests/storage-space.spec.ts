import { test, expect, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const megabyte = 1024 * 1024;
const badge = (page: Page) => page.locator(".saved");
const editor = (page: Page) => page.locator(".cm-content").first();

// The offline copy of the app would take most of the little space in these tests.
test.use({ serviceWorkers: "block" });

// Chromium then refuses real writes, just as on a full computer. It remembers for
// half a minute how much room there was, so set this before Clover opens.
async function setSpace(page: Page, quotaSize?: number) {
  const session = await page.context().newCDPSession(page);
  const { origin } = new URL(page.url());
  await session.send("Storage.overrideQuotaForOrigin", { origin, quotaSize });
}
async function openWithSpace(page: Page, bytes: number) {
  // A file of the same site that doesn't start Clover.
  await page.goto("/third-party/notices.txt");
  await setSpace(page, bytes);
}
async function openProgram(page: Page) {
  await openExamples(page);
  await page.locator(".tab", { hasText: "main.c" }).click();
  await expect(badge(page)).toHaveText("Saved locally");
}
async function write(page: Page, text: string) {
  await editor(page).fill(text);
  await expect(badge(page)).toHaveText("Saved locally");
}
const importLargeFile = (page: Page, bytes: number) =>
  page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "large.bin",
      mimeType: "application/octet-stream",
      buffer: Buffer.alloc(bytes),
    });
const largeFile = (page: Page) =>
  page.locator(".file-name", { hasText: "large.bin" });

test("a full browser keeps the last save, says so and saves once there is room", async ({
  page,
}) => {
  await openWithSpace(page, 3 * megabyte);
  await openProgram(page);
  await write(page, "int last_save;");
  await importLargeFile(page, 4 * megabyte);
  await expect(badge(page)).toHaveText("Not saved · storage is full");
  await expect(page.locator(".toast")).toContainText("Your last save is safe");

  // Another tab shows what storage holds.
  const other = await page.context().newPage();
  await other.goto("/");
  await expect(editor(other)).toContainText("last_save");
  await expect(largeFile(other)).toHaveCount(0);
  await other.close();

  await badge(page).click();
  const dialog = page.getByRole("dialog", { name: "Saved work and storage" });
  await expect(dialog).toContainText("Your newest changes are not saved");
  await setSpace(page);
  await dialog.getByRole("button", { name: "Free space" }).click();
  await expect(dialog).toContainText("Everything is saved in this browser.");
  await page.keyboard.press("Escape");
  await expect(badge(page)).toHaveText("Saved locally");
  await page.reload();
  await expect(largeFile(page)).toBeVisible();
});

test("downloads make way for new work before anything is lost", async ({
  page,
}) => {
  await openWithSpace(page, 6 * megabyte);
  await page.evaluate(async (size) => {
    const cache = await caches.open("clover-llvm-22-v1");
    await cache.put("/compiler", new Response(new Uint8Array(size)));
  }, 3 * megabyte);
  await openProgram(page);
  await importLargeFile(page, 4 * megabyte);
  await expect(page.locator(".toast")).toContainText(
    "the compiler will download again",
  );
  await expect(badge(page)).toHaveText("Saved · storage is almost full");
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
  await page.reload();
  await expect(largeFile(page)).toBeVisible();
});

test("the newest work counts more than the small steps in History", async ({
  page,
}) => {
  await openWithSpace(page, 2.5 * megabyte);
  await openProgram(page);
  // History keeps the imported file beside the edited one. Both don't fit.
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "large.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(("long ".repeat(200) + "\n").repeat(1400)),
    });
  const file = page.locator(".file-name", { hasText: "large.txt" });
  await file.click();
  await expect(editor(page)).toContainText("long");
  await expect(badge(page)).toHaveText("Saved locally");
  await editor(page).press("Control+Home");
  await page.keyboard.type("newest ");
  await expect(page.locator(".toast")).toContainText(
    "without the small steps in History",
  );
  await expect(badge(page)).toHaveText("Saved · storage is almost full");
  await page.reload();
  await expect(editor(page)).toContainText("newest");
});

test("little space gives a warning while everything is still saved", async ({
  page,
}) => {
  // Chromium never reports a small number here. Firefox can.
  await page.addInitScript(() => {
    navigator.storage.estimate = async () => ({
      usage: 100 * 1024 * 1024,
      quota: 130 * 1024 * 1024,
    });
  });
  await page.goto("/");
  await expect(badge(page)).toHaveText("Saved · storage is almost full");
  await expect(page.locator(".toast")).toContainText("Storage is almost full");
  await badge(page).click();
  await expect(page.getByRole("dialog")).toContainText(
    "100 MiB used, 30 MiB left",
  );
});

test("the browser is asked to keep the work only once there is some", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let kept = false;
    const calls = { count: 0 };
    Object.assign(window, { calls });
    navigator.storage.persisted = async () => kept;
    navigator.storage.persist = async () => {
      calls.count++;
      // Refuses the first time, as Chromium does for a new site.
      return (kept = calls.count > 1);
    };
  });
  const asked = () =>
    page.evaluate(
      () => (window as unknown as { calls: { count: number } }).calls.count,
    );
  await openProgram(page);
  expect(await asked()).toBe(0);
  await write(page, "int work;");
  await expect.poll(asked).toBe(1);
  await badge(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Not protected yet");
  await dialog.getByRole("button", { name: "Protect my work" }).click();
  await expect(dialog).toContainText("will not delete your work");
  // A refusal is not followed by the same question at every start.
  await page.reload();
  await write(page, "int more_work;");
  expect(await asked()).toBe(0);
});
