import { test, expect } from "@playwright/test";
test("clipboard paste feeds complete lines to fgets, preserves a draft and waits for explicit EOF", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./");
  const program = `#include <stdio.h>
int main(void){
  char buf[64]; int i=0;
  while (fgets(buf,sizeof buf,stdin)) printf("line %d=[%s]",++i,buf);
  puts("end of input");
  return 0;
}`;
  await page.locator('input[type="file"]').setInputFiles({
    name: "paste.c",
    mimeType: "text/plain",
    buffer: Buffer.from(program),
  });
  await expect(page.locator(".tab.current")).toContainText("paste.c");
  await page.keyboard.press("F5");
  const input = page.getByLabel("Program input");
  const terminal = page.locator(".console");
  const paste = async (text: string) => {
    await page.evaluate((text) => navigator.clipboard.writeText(text), text);
    await input.press("Control+v");
  };
  await paste("alpha\nbeta\n");
  const preview = page.getByRole("region", { name: "Review terminal paste" });
  await expect(preview).toContainText("Final newline included");
  await preview.getByRole("button", { name: "Send 2 lines" }).click();
  await expect(terminal).toContainText("line 1=[alpha\n]");
  await expect(terminal).toContainText("line 2=[beta\n]");
  await paste("\nlast");
  await expect(preview).toContainText("Blank line");
  await expect(preview).toContainText("No final newline");
  await preview.getByRole("button", { name: "Send 1 line" }).click();
  await expect(input).toHaveValue("last");
  await expect(terminal).toContainText("line 3=[\n]");
  await input.press("End");
  await paste("!\nextra");
  await page.keyboard.press("Escape");
  await expect(input).toHaveValue("last");
  await expect(input).toBeFocused();
  await paste("!");
  await expect(input).toHaveValue("last!");
  await input.press("Enter");
  await expect(terminal).toContainText("line 4=[last!\n]");
  await expect(terminal).not.toContainText("end of input");
  await input.press("Control+d");
  await expect(terminal).toContainText("end of input");
});

test("an early exit discards queued lines and the unfinished draft before the next run", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "single.c",
    mimeType: "text/plain",
    buffer: Buffer.from(
      '#include <stdio.h>\nint main(void){int n; if(scanf("%d",&n)==1)printf("read=%d",n); return 0;}',
    ),
  });
  await expect(page.locator(".tab.current")).toContainText("single.c");
  const input = page.getByLabel("Program input");
  const terminal = page.locator(".console");
  await page.keyboard.press("F5");
  await expect(input).toBeVisible();
  await page.evaluate(() => navigator.clipboard.writeText("7\n19\npartial"));
  await input.press("Control+v");
  await page.getByRole("button", { name: "Send 2 lines" }).click();
  await expect(terminal).toContainText("read=7");
  await expect(terminal).toContainText("exited with code 0");
  await page.keyboard.press("F5");
  await expect(input).toHaveValue("");
  await input.fill("42");
  await input.press("Enter");
  await expect(terminal).toContainText("read=42");
  await expect(terminal).not.toContainText("read=19");
});
