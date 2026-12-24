import { expect, test } from "@playwright/test";
import { skipSetup } from "./examples";

test("start an empty workspace, keep it after a reload and switch back", async ({
  page,
}) => {
  await page.goto("./");
  const menu = page.locator(".menubar").getByText("File", { exact: true });
  const dialog = page.getByRole("dialog");
  const name = dialog.getByRole("textbox", { name: "Workspace name" });
  await menu.click();
  await page.getByRole("menuitem", { name: "New workspace…" }).click();
  await expect(name).toHaveValue("New workspace");
  await name.fill("my WORKSPACE");
  await name.press("Enter");
  await expect(dialog).toContainText("already in use");
  await name.fill("Chess engine");
  await name.press("Enter");

  const root = page.locator(".tree-root");
  await expect(root).toContainText("Chess engine");
  await expect(page.locator(".file-row")).toHaveCount(0);
  await page.getByRole("button", { name: "New file", exact: true }).click();
  await dialog.getByRole("textbox").fill("src/main.c");
  await page.keyboard.press("Enter");
  await skipSetup(page);
  await expect(page.locator(".tab.current")).toContainText("main.c");
  await expect(page.locator(".saved")).toContainText("Saved locally");

  await page.reload();
  await expect(root).toContainText("Chess engine");
  // Folders are closed whenever a workspace opens.
  await expect(page.locator(".folder-row")).toHaveCount(1);
  await expect(page.locator(".file-row")).toHaveCount(0);
  await page.getByRole("button", { name: "Switch workspace" }).click();
  await dialog.getByRole("button", { name: /My workspace ·/ }).click();
  await expect(page.locator(".file-row")).toHaveCount(3);
});
