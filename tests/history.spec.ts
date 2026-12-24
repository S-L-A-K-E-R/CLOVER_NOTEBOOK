import { expect, test, type Page } from "@playwright/test";
import { openExamples } from "./examples";

const line = (page: Page, name: RegExp) =>
  page.locator(".history-steps").getByRole("button", { name });
const code = (page: Page) => page.locator(".cm-content").first();
const openHistory = (page: Page) =>
  page.getByRole("button", { name: "History", exact: true }).click();

async function type(page: Page, text: string) {
  await code(page).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text);
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await openExamples(page);
  await page.locator(".tab").filter({ hasText: "main.c" }).click();
});

test("each line says what happened, and a click goes there and back", async ({
  page,
}) => {
  await openHistory(page);
  await expect(page.locator(".sidebar")).toContainText("will be listed here");
  await type(page, "int main(void){\nreturn 7;\n}\n");
  await expect(line(page, /^Edited main\.c.*\+2/)).toHaveAttribute(
    "aria-current",
    "true",
  );
  await line(page, /^Before changes to main\.c/).click();
  await expect(code(page)).not.toContainText("return 7");
  await expect(line(page, /^Restored main\.c/)).toBeVisible();
  await line(page, /^Edited main\.c/).click();
  await expect(code(page)).toContainText("return 7");
  await expect(page.locator(".tab").filter({ hasText: "main" })).toHaveCount(1);

  await code(page).click();
  await page.keyboard.press("Alt+Shift+f");
  await expect(line(page, /^Formatted main\.c/)).toBeVisible();

  await expect(page.locator(".saved")).toContainText("Saved locally");
  await page.reload();
  await openHistory(page);
  await expect(line(page, /^Formatted main\.c/)).toBeVisible();
  await expect(line(page, /^Edited main\.c/)).toBeVisible();
});

test("a deleted file comes back under its own name", async ({ page }) => {
  await page
    .locator(".file-row", { hasText: "main.c" })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.locator(".tab").filter({ hasText: "main.c" })).toHaveCount(
    0,
  );
  await openHistory(page);
  await line(page, /^Deleted main\.c/).click();
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await expect(line(page, /^Restored main\.c/)).toBeVisible();
});

test("lines saved before Clover recorded what happened still work", async ({
  page,
}) => {
  await type(page, "int saved;");
  await expect(page.locator(".saved")).toContainText("Saved locally");
  // Rewrite the stored lines in the shape that earlier versions used.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("clover-notebook-v1", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const tx = request.result.transaction("workbench", "readwrite");
          const store = tx.objectStore("workbench");
          const read = store.get("current");
          read.onsuccess = () => {
            const { result } = read;
            const file = result.workspace.files.find(
              (f: { name: string }) => f.name === "main.c",
            );
            result.versions = [
              { id: "old", when: 0, file: { ...file, source: "int older;" } },
            ];
            store.put(result, "current");
          };
          tx.oncomplete = () => resolve();
        };
      }),
  );
  await page.reload();
  await openHistory(page);
  await line(page, /^Saved version of main\.c/).click();
  await expect(code(page)).toContainText("int older;");
  await line(page, /^Before changes to main\.c/).click();
  await expect(code(page)).toContainText("int saved;");
});
