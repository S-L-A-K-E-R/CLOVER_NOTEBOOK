import { test, expect, type Page } from "@playwright/test";

const setup = (page: Page) =>
  page.getByRole("dialog", { name: "Make Clover Notebook yours" });
const warnings = (page: Page) => setup(page).getByRole("status");
async function create(page: Page, button: string, name: string) {
  await page.getByRole("button", { name: button, exact: true }).first().click();
  await page.getByLabel("File name").fill(name);
  await page.keyboard.press("Enter");
  await expect(page.locator(".tab.current")).toContainText(name);
}
async function write(page: Page, source: string) {
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(source);
}

test("the first program asks once which C it is and how strict Clang should be", async ({
  page,
}) => {
  await page.goto("./");
  await expect(setup(page)).toBeHidden();
  // Not C, so there is nothing to choose.
  await create(page, "New file", "notes.md");
  await expect(setup(page)).toBeHidden();

  await create(page, "New file", "game.c");
  await expect(setup(page)).toContainText("Which C do you write?");
  const relaxed = setup(page).getByRole("radio", { name: /^Relaxed/ });
  await expect(relaxed).toBeChecked();
  await expect(relaxed).toBeFocused();
  await expect(warnings(page)).toContainText("1 warning ");
  for (const count of [2, 3, 4]) {
    await page.keyboard.press("ArrowRight");
    await expect(warnings(page)).toContainText(`${count} warnings`);
  }
  await setup(page)
    .getByRole("radio", { name: /^Balanced/ })
    .check();
  await setup(page).getByRole("radio", { name: /^C11/ }).check();
  await setup(page).getByLabel("GNU extensions").check();
  // The other language has choices of its own.
  await setup(page).getByRole("button", { name: "C++", exact: true }).click();
  await expect(setup(page)).toContainText("Which C++ do you write?");
  await setup(page)
    .getByRole("radio", { name: /^C\+\+20/ })
    .check();
  await setup(page).getByRole("button", { name: "Start coding" }).click();
  await expect(setup(page)).toBeHidden();
  await expect(page.getByLabel("C standard", { exact: true })).toHaveText(
    "GNU11",
  );

  await write(
    page,
    "int main(int count, char **values) {\n    int unused;\n    return 0;\n}\n",
  );
  await page.keyboard.press("F8");
  // Balanced reports the variable. The parameters are for Strict.
  const messages = page.locator(".cm-inline-message");
  await expect(messages).toHaveCount(1);
  await expect(messages).toHaveAttribute("data-message", /unused variable/);

  await expect(page.locator(".saved")).toContainText("Saved locally");
  await page.reload();
  await create(page, "New file", "next.cpp");
  await expect(setup(page)).toBeHidden();
  await expect(page.getByLabel("C++ standard")).toHaveText("C++20");
});

test("closing the setup keeps the settings, and Settings opens it again", async ({
  page,
}) => {
  await page.goto("./");
  await create(page, "New C++ file", "game.cpp");
  await expect(setup(page)).toContainText("Which C++ do you write?");
  await setup(page)
    .getByRole("radio", { name: /^Expert/ })
    .check();
  await page.keyboard.press("Escape");
  await expect(setup(page)).toBeHidden();
  await create(page, "New file", "other.cpp");
  await expect(setup(page)).toBeHidden();

  await page.getByRole("button", { name: "Settings" }).first().click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("button", { name: "Compiler" }).click();
  await expect(settings.getByLabel(/^Strictness/)).toHaveValue("relaxed");
  await settings.getByLabel(/^Strictness/).selectOption("strict");
  await expect(settings).toContainText("-Wall -Wextra");
  await settings.getByRole("button", { name: /^Guided setup/ }).click();
  await expect(
    setup(page).getByRole("radio", { name: /^Strict/ }),
  ).toBeChecked();
});

test("someone who already uses Clover keeps the strictness they had", async ({
  page,
}) => {
  await page.goto("./");
  await create(page, "New file", "game.c");
  await page.keyboard.press("Escape");
  await expect(page.locator(".saved")).toContainText("Saved locally");
  // As it was saved before there were levels.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("clover-notebook-v1", 1);
        open.onsuccess = () => {
          const change = open.result.transaction("workbench", "readwrite");
          const store = change.objectStore("workbench");
          const read = store.get("current");
          read.onsuccess = () => {
            const { strictness, setUp, ...settings } = read.result.settings;
            store.put(
              { ...read.result, settings: { ...settings, warnings: true } },
              "current",
            );
          };
          change.oncomplete = () => resolve();
          change.onerror = () => reject(change.error);
        };
      }),
  );
  await page.reload();
  await create(page, "New file", "second.c");
  await expect(
    setup(page).getByRole("radio", { name: /^Strict/ }),
  ).toBeChecked();
});
