import { test, expect } from "@playwright/test";
import { openLibraries, saveReport } from "./libraryPanel.ts";

test("a library shows what the web cannot offer before it is used", async ({
  page,
}) => {
  await openLibraries(page);
  await page.getByLabel("Search libraries").fill("time.h");
  const row = page.locator(".catalog-name").filter({ hasText: "time.h" });
  await expect(row.locator("small")).toHaveText(["Partial", "C90"]);
  await row.click();
  await expect(page.locator(".catalog-detail .warning")).toContainText(
    "clock Needs C23 or C++.",
  );
  await expect(page.getByRole("button", { name: "Add include" })).toBeVisible();
});

test("an unavailable library stands out in red", async ({ page }) => {
  await openLibraries(page);
  await page.getByLabel("Search libraries").fill("setjmp.h");
  const row = page.locator(".catalog-name").filter({ hasText: "setjmp.h" });
  await expect(row.locator("small")).toHaveText(["Unavailable"]);
  const red = await page.evaluate(() => {
    const sample = document.createElement("i");
    sample.style.color = "var(--bad)";
    document.body.append(sample);
    const color = getComputedStyle(sample).color;
    sample.remove();
    return color;
  });
  await expect(row.locator("small")).toHaveCSS("color", red);
  await expect(row).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await row.click();
  await expect(page.locator(".catalog-detail .unavailable")).toContainText(
    "Needs C23 or C++.",
  );

  // The newer C library, which C23 programs use, has it.
  await page.getByRole("button", { name: "C standard" }).click();
  await page.getByRole("menuitem", { name: "C23" }).click();
  await expect(row.locator("small")).toHaveText(["C90"]);
  await expect(page.locator(".catalog-detail .unavailable")).toHaveCount(0);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Check setjmp.h" });
  await expect(dialog.getByRole("status")).toContainText("4 working");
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
  await expect(clock).toContainText("Needs C23 or C++.");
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
  await page.getByRole("button", { name: "Explorer", exact: true }).click();
  await page.locator(".file-name", { hasText: "main.c" }).click();
  await page.locator(".run").first().click();
  await expect(page.locator(".console")).toContainText("Hello, Clover!");
});
