import { test, expect } from "@playwright/test";
import { zipSync, strToU8 } from "fflate";

test("preview skipped paths and conflicts, then isolate both datasets across reload", async ({
  page,
}) => {
  await page.goto("./");
  const source =
    '#include <stdio.h>\nint main(void){int a,b; FILE *f=fopen("input.txt","r"); if(!f||fscanf(f,"%d%d",&a,&b)!=2)return 1; printf("total=%d\\n",a+b);return 0;}';
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles(
    [
      ["input.txt", "19 23"],
      ["solve.c", source],
    ].map(([name, value]) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(value),
    })),
  );
  await expect(page.locator(".tab.current")).toContainText("solve.c");
  const archive = {
    name: "day2.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync({
        "day2.c": strToU8(source),
        "input.txt": strToU8("3 4"),
        "odd?name/helper.c": strToU8(""),
      }),
    ),
  };
  await picker.setInputFiles(archive);
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("Conflicts with input.txt");
  await expect(modal).toContainText("odd?name/helper.c");
  await page.getByLabel("Destination").selectOption("both");
  await expect(modal).toContainText("input-2.txt");
  await page.keyboard.press("Escape");
  await expect(page.locator(".file-row")).toHaveCount(5);
  await picker.setInputFiles(archive);
  await page.getByRole("button", { name: "Open new workspace" }).click();
  await expect(page.locator(".file-row")).toHaveCount(2);
  await expect(page.locator(".tab.current")).toContainText("day2.c");
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("total=7");
  await expect(page.locator(".saved")).toContainText("Saved locally");
  await page.reload();
  await page.getByRole("button", { name: "Switch workspace" }).click();
  await page.getByRole("button", { name: /My workspace ·/ }).click();
  await expect(page.locator(".tab.current")).toContainText("solve.c");
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("total=42");
});

test("an archive with nothing to open makes no changes and replacing a file keeps one tab and a backup", async ({
  page,
}) => {
  await page.goto("./");
  const picker = page.locator('input[type="file"]');
  await picker.setInputFiles({
    name: "nested.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync({ "project/.git/config": strToU8("[core]") })),
  });
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("project/.git");
  await expect(modal).toContainText("Nothing to open");
  await page.keyboard.press("Escape");
  await picker.setInputFiles({
    name: "main.c",
    mimeType: "text/plain",
    buffer: Buffer.from("int main(void){return 11;}"),
  });
  await page.getByLabel("Destination").selectOption("replace");
  await modal.getByRole("button", { name: "Replace and import" }).click();
  await expect(page.locator(".tab").filter({ hasText: "main.c" })).toHaveCount(
    1,
  );
  await expect(page.locator(".cm-content")).toContainText("return 11");
  await page.getByRole("button", { name: "History", exact: true }).click();
  await page.getByRole("button", { name: /^Replaced main\.c/ }).click();
  await expect(page.locator(".tab").filter({ hasText: "main.c" })).toHaveCount(
    1,
  );
  await expect(page.locator(".cm-content")).not.toContainText("return 11");
});
