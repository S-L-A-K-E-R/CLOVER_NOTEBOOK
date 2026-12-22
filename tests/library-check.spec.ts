import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { catalog } from "../src/catalog.ts";
import { parseChecks } from "../src/checks/plan.ts";
import { limitOf } from "../src/webLimits.ts";

async function openLibraries(page: Page) {
  await page.goto("./");
  await page.getByLabel("Libraries", { exact: true }).click();
}
async function saveReport(page: Page) {
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save report" }).click();
  return readFileSync(await (await saved).path(), "utf8");
}

test("a library shows what the web cannot offer before it is used", async ({
  page,
}) => {
  await openLibraries(page);
  await page.getByLabel("Search libraries").fill("time.h");
  const row = page.locator(".catalog-name").filter({ hasText: "time.h" });
  await expect(row).toContainText("Partial");
  await row.click();
  await expect(page.locator(".catalog-detail .warning")).toContainText(
    "clock Not available on the web.",
  );
  await expect(page.getByRole("button", { name: "Add include" })).toBeVisible();
});

test("check one library, read the results and save them", async ({ page }) => {
  await openLibraries(page);
  await page.getByLabel("Search libraries").fill("time.h");
  await page.locator(".catalog-name").filter({ hasText: "time.h" }).click();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Check time.h" });
  await expect(dialog.getByRole("status")).toContainText("Check complete.");
  await expect(dialog.getByRole("status")).toContainText("1 not available");
  await dialog.locator("summary").click();
  const clock = dialog
    .locator("li")
    .filter({ has: page.getByText("clock", { exact: true }) });
  await expect(clock.getByLabel("Not available")).toBeVisible();
  await expect(clock).toContainText("timespec_get");
  const report = await saveReport(page);
  expect(report).toContain("WORKS  strftime");
  expect(report).toContain("NOT AVAILABLE  clock");
  expect(report).not.toContain("NOT WORKING");
});

test("closing the dialog stops the check and leaves the workspace alone", async ({
  page,
}) => {
  await openLibraries(page);
  await page.getByRole("button", { name: "Check libraries" }).click();
  const dialog = page.getByRole("dialog", { name: "Check libraries" });
  await expect(dialog.getByRole("progressbar")).toBeVisible();
  await expect.poll(() => page.workers().length).toBeGreaterThan(0);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.workers().length).toBe(0);
  await page.locator(".tab").filter({ hasText: "main.c" }).click();
  await page.locator(".run").first().click();
  await expect(page.locator(".console")).toContainText("Hello, Clover!");
});

test("every feature of every library works or is a known web limit @all-libraries", async ({
  page,
}, info) => {
  await openLibraries(page);
  await page.getByRole("button", { name: "Check libraries" }).click();
  await expect(page.getByRole("status")).toContainText("Check complete.", {
    timeout: 240000,
  });
  const report = await saveReport(page);
  await info.attach("library-check.txt", { body: report });
  console.log(report.split("\n")[0]);
  const lines = report.split("\n").map((line) => line.trim());

  // Compare with the check files, so a result cannot go missing.
  const wrong: string[] = [];
  for (const { header, edition } of catalog) {
    const name = header.split("/").pop()!.replace(/\.h$/, ".c");
    const start = lines.findIndex((line) => line.startsWith(header + " · "));
    const end = lines.indexOf("", start);
    const results = lines.slice(start, end < 0 ? undefined : end);
    for (const { title, names } of parseChecks(
      readFileSync(`src/checks/c/${name}`, "utf8"),
    ).checks) {
      const limited = !!limitOf(header, names);
      // C23 headers and threads work in part, but stay blocked as a whole.
      const mayWork = !limited || edition === "C23" || header === "threads.h";
      const works = results.includes(`WORKS  ${title}`);
      const missing = results.includes(`NOT AVAILABLE  ${title}`);
      if (!(works && mayWork) && !(missing && limited))
        wrong.push(
          works
            ? `${header}: ${title} works now. Remove it from src/webLimits.ts.`
            : `${header}: ${title}`,
        );
    }
  }
  expect(wrong, report).toEqual([]);
});
