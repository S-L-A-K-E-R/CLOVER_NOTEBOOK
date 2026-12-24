import { expect, test as base, type Page } from "@playwright/test";
import { serveReleases } from "./releases";
import { openExamples } from "./examples";

const test = base.extend<{ site: Awaited<ReturnType<typeof serveReleases>> }>({
  site: async ({}, use) => {
    const site = await serveReleases();
    await use(site);
    await site.close();
  },
});
const started = (page: Page) => expect(page.locator(".app")).toBeVisible();
const shells = (page: Page) =>
  page.evaluate(async () =>
    (await caches.keys()).filter((name) => name.startsWith("clover-shell-")),
  );
// What happens by itself ten minutes after a visit.
const forgetDownloads = async (page: Page) =>
  (await page.context().newCDPSession(page)).send("Network.clearBrowserCache");

test("Clover starts after two releases within ten minutes", async ({
  page,
  context,
  site,
}) => {
  await page.goto(site.url);
  await started(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  site.release = 2;
  await page.reload();
  await expect.poll(() => shells(page)).toContain("clover-shell-2");
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          !!(await navigator.serviceWorker.getRegistration())?.waiting,
      ),
    )
    .toBe(true);
  // The new release takes over once no page uses the old one.
  await page.close();
  const next = await context.newPage();
  await forgetDownloads(next);
  await next.goto(site.url);
  await started(next);
  await expect.poll(() => shells(next)).toEqual(["clover-shell-2"]);
});

test("a release replaces an offline copy that cannot start", async ({
  page,
  site,
}) => {
  // Release 1 as it was before Clover could recover by itself.
  site.edit = (path, text) =>
    path === "/index.html" && site.release === 1
      ? text.replace(/<script>[^]*?<\/script>/, "")
      : text;
  await page.goto(site.url);
  await started(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const cache = await caches.open("clover-shell-1");
    const html = await (await cache.match("./"))!.text();
    await cache.put(
      "./",
      new Response(html.replace("index-Release1", "index-Release0"), {
        headers: { "Content-Type": "text/html" },
      }),
    );
  });
  await page.reload();
  await expect(page.getByAltText("Loading CLOVER NOTEBOOK")).toBeVisible();
  await expect(page.locator(".app")).toHaveCount(0);

  site.release = 2;
  await page.reload();
  await expect.poll(() => shells(page)).toEqual(["clover-shell-2"]);
  await page.reload();
  await started(page);
});

test("Clover recovers when its main script is gone, and keeps the files", async ({
  page,
  site,
}) => {
  await openExamples(page, site.url);
  await page.getByRole("button", { name: "Close signals.ccnb" }).click();
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".saved")).toHaveText("Saved locally");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    await (
      await caches.open("clover-shell-1")
    ).delete(
      document.querySelector<HTMLScriptElement>("script[type=module]")!.src,
    );
  });
  await forgetDownloads(page);
  site.release = 2;
  await page.reload();
  await started(page);
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await expect.poll(() => shells(page)).toEqual(["clover-shell-2"]);
});

test("Clover explains a failed start, without reloading forever", async ({
  page,
  site,
}) => {
  let visits = 0;
  page.on("domcontentloaded", () => visits++);
  site.edit = (path, text) =>
    path === "/index.html" ? text.replace("Release1", "Missing") : text;
  await page.goto(site.url);
  await expect(page.getByRole("status")).toContainText("could not load");
  expect(visits).toBe(2);

  site.edit = (_path, text) => text;
  await page.getByRole("button", { name: "Load the latest version" }).click();
  await started(page);
  expect(visits).toBe(3);
});

test("a slow start offers the latest version and keeps the offline copy without a connection", async ({
  page,
  context,
  site,
}) => {
  await page.goto(site.url);
  await started(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    // Stands in for scripts that load but never get Clover to start.
    const cache = await caches.open("clover-shell-1");
    const { src } = document.querySelector<HTMLScriptElement>(
      "script[type=module]",
    )!;
    await cache.put(
      src,
      new Response("", { headers: { "Content-Type": "text/javascript" } }),
    );
  });
  await context.setOffline(true);
  await page.reload();
  const help = page.getByRole("status");
  await expect(help).toContainText("longer than usual");
  const latest = page.getByRole("button", { name: "Load the latest version" });
  await latest.click();
  await expect(help).toContainText("Check your connection");
  expect(await shells(page)).toEqual(["clover-shell-1"]);

  await context.setOffline(false);
  site.release = 2;
  await latest.click();
  await started(page);
  await expect(latest).toHaveCount(0);
});
