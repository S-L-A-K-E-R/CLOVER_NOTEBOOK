import { test, expect } from "@playwright/test";
import { openExamples } from "./examples";

test("renaming a notebook keeps output that arrived while the dialog was open", async ({
  page,
}) => {
  await openExamples(page);
  await expect(page.locator(".plot canvas")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "slow.ccnb",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "clover-c-notebook",
        version: 1,
        // Free mode records every clock read, which would end this wait early.
        executionMode: "top-to-bottom",
        cells: [
          {
            kind: "code",
            source:
              '#include <time.h>\ntime_t end = time(NULL) + 5;\nwhile (time(NULL) < end) {}\nprintf("finished %d\\n", 6 * 7);',
          },
        ],
      }),
    ),
  });
  await expect(page.locator(".tab.current")).toContainText("slow.ccnb");
  const run = page.locator(".run");
  await run.locator("button").first().click();
  await expect(page.locator("footer")).toContainText("Running");

  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: "Rename file" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(run).toHaveClass(/stop/);
  await expect(run).not.toHaveClass(/stop/);
  const cell = page.locator(".cell").first();
  await expect(cell).toContainText("finished 42");

  await dialog.locator("input").fill("renamed.ccnb");
  await dialog.locator("input").press("Enter");
  await expect(page.locator(".tab.current")).toContainText("renamed.ccnb");
  await expect(cell).toContainText("finished 42");
});
