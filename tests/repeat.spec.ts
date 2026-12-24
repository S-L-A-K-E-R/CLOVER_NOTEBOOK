import { test, expect } from "@playwright/test";
import { openExamples } from "./examples";

test("terminal follows the previous action across tabs and edits, including Build only", async ({
  page,
}) => {
  await openExamples(page);
  await page.locator('input[type="file"]').setInputFiles(
    ["sample.txt", "solve.c"].map((name) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(
        name === "solve.c" ? "int main(void){return 7;}" : "data",
      ),
    })),
  );
  await expect(page.locator(".tab.current")).toContainText("solve.c");
  await page.keyboard.press("F8");
  const terminal = page.locator(".console");
  await expect(terminal).toContainText("exited with code 7");
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("int main(void){return 19;}");
  await page.locator(".tab").getByText("sample.txt").click();
  await page.getByRole("button", { name: "Rerun solve.c" }).click();
  await expect(terminal).toContainText("exited with code 19");
  await expect(page.locator(".tab.current")).toContainText("sample.txt");
  await page.locator(".tab").getByText("solve.c").click();
  await page.locator(".menubar").getByText("Run", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Build only" }).click();
  await expect(terminal).toContainText("Build succeeded");
  await page.locator(".tab").getByText("main.c").click();
  await page.getByRole("button", { name: "Build again · solve.c" }).click();
  await expect(terminal).toContainText("Build succeeded");
  await expect(terminal).not.toContainText("Process exited");
  await page.getByLabel("Options for solve.c").click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  const choice = terminal.getByLabel("New target");
  await expect(choice).toHaveValue("");
  await choice.selectOption({ label: "main.c" });
  await terminal.getByRole("button", { name: "Build", exact: true }).click();
  await expect(terminal).toContainText("Build again · main.c");
  await expect(terminal).not.toContainText("Process exited");
});
