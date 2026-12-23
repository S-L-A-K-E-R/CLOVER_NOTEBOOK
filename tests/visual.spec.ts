import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) =>
  page.getByLabel(name, { exact: true });
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Visual editor" });
const generated = (page: Page) => dialog(page).getByLabel("Generated source");
const inspect = (page: Page) =>
  page.getByRole("complementary", { name: "Block properties" });

async function load(page: Page, name: string, source: string) {
  await page.locator('input[type="file"]').setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from(source),
  });
  await expect(page.locator(".tab.current")).toContainText(name);
}

async function edit(page: Page) {
  await button(page, "Code map").click();
  await button(page, "Visual editor").click();
  await expect(
    dialog(page).getByRole("region", { name: "Programming board" }),
  ).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("./");
  await expect(page.locator(".plot canvas")).toBeVisible();
});

test("make an entire program visually, run it and reopen the same blocks for a reversible edit", async ({
  page,
}) => {
  const click = (name: string) => button(page, name).click();
  await load(page, "empty.c", "");
  await edit(page);
  await click("Add Main");
  await click("Add Variable");
  await field(page, "Name").fill("answer");
  await click("Add Operation");
  await field(page, "Operator").selectOption("*");
  await field(page, "Left").fill("6");
  await field(page, "Right").fill("7");
  await click("Review code");
  await expect(button(page, "Apply to code")).toBeDisabled();
  await expect(dialog(page).getByRole("alert")).toContainText("Connect");
  await click("Show block");
  await button(page, "Output of Multiply").dragTo(
    button(page, "Connect Value of answer"),
  );
  await expect(dialog(page)).not.toContainText("unconnected");
  await click("Add Print number");
  await expect(field(page, "Value 1")).toHaveValue("answer");
  await click("Review code");
  const source =
    '#include <stdio.h>\nint main(void) {\n    int answer = (6 * 7);\n    printf("%d\\n", answer);\n    return 0;\n}\n';
  await expect.poll(() => generated(page).textContent()).toBe(source);
  await click("Apply to code");
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".cm-content")).toContainText(
    "int answer = (6 * 7);",
  );
  await page.keyboard.press("F8");
  await expect(page.locator(".terminal")).toContainText("42");
  await edit(page);
  await click("Inspect Multiply");
  await field(page, "Right").fill("8");
  await click("Undo visual change");
  await expect(field(page, "Right")).toHaveValue("7");
  await click("Redo visual change");
  await expect(field(page, "Right")).toHaveValue("8");
  await click("Review code");
  await expect
    .poll(() => generated(page).textContent())
    .toBe(source.replace("* 7", "* 8"));
  await click("Apply to code");
  await expect(page.locator(".cm-content")).toContainText("6 * 8");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".cm-content")).toContainText("6 * 7");
  await click("History");
  await expect(page.locator(".match").first()).toContainText("empty.c");
});

test("an existing C++ function opens from its map and edits only the chosen operand", async ({
  page,
}) => {
  const original =
    "#include <iostream>\n// Keep this comment.\nint scale (int n) {\n\treturn n * 2;\n}\nint main() { std::cout << scale(6); }\n";
  const click = (name: string) => button(page, name).click();
  await load(page, "measure.cpp", original);
  await click("Code map");
  await click("Function scale");
  await click("Edit visually");
  await click("Inspect Multiply");
  await expect(field(page, "Left")).toHaveValue("n");
  await field(page, "Right").fill("7");
  await page.keyboard.press("Escape");
  const discard = page.getByRole("dialog", { name: "Discard visual changes?" });
  await expect(discard).toBeVisible();
  await discard.getByRole("button", { name: "Keep editing" }).click();
  await click("Review code");
  await expect
    .poll(() => generated(page).textContent())
    .toBe(original.replace("* 2", "* 7"));
  await click("Apply to code");
  await expect(page.locator(".cm-content")).toContainText("return n * 7;");
  await page.keyboard.press("Control+k");
  await page
    .getByPlaceholder("Type a filename or command…")
    .fill("Visual editor");
  await page.keyboard.press("Enter");
  await click("Add Print text");
  await dialog(page)
    .getByRole("button", { name: "Code map", exact: true })
    .click();
  await discard.getByRole("button", { name: "Discard changes" }).click();
  await expect(page.getByRole("group", { name: "Code diagram" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".cm-content")).not.toContainText("puts");
  await expect(page.locator(".cm-content")).toContainText(
    "std::cout << scale(6)",
  );
});

test("palette drop, keyboard ports, dragging, branches, and execution order have separate effects", async ({
  page,
}) => {
  const click = (name: string) => button(page, name).click();
  await load(
    page,
    "order.c",
    "int main(void){\n  int x = 1;\n  int y = 2;\n  return 0;\n}\n",
  );
  await edit(page);
  await button(page, "Add If / else").dragTo(button(page, "Inspect y"));
  await click("Open Then of If");
  await click("Add Print text");
  await field(page, "Text").fill("yes");
  await click("Up one board");
  await click("Open Else of If");
  await click("Add Print text");
  await field(page, "Text").fill("no");
  await click("Up one board");
  await button(page, "Output of x").press("Enter");
  await button(page, "Connect Value of y").press("Space");
  await expect(inspect(page).getByLabel("Value", { exact: true })).toHaveValue(
    "x",
  );
  await button(page, "Next after x").press("Enter");
  await button(page, "Before If").press("Space");
  const block = button(page, "Inspect x");
  const original = (await block.boundingBox())!;
  await page.mouse.move(original.x + 35, original.y + 10);
  await page.mouse.down();
  await page.mouse.move(original.x + 85, original.y + 30, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(async () => (await block.boundingBox())!.x - original.x)
    .toBeCloseTo(50, 0);
  await click("Reset layout");
  await click("Review code");
  const code = (await generated(page).textContent())!;
  expect(code).toMatch(
    /int x = 1;\s+if .*{\s+puts\("yes"\);\s+} else {\s+puts\("no"\);\s+}\s+int y = x;/,
  );
  expect(code.match(/#include <stdio.h>/g)).toHaveLength(1);
});

test("only the chosen notebook cell changes and its old output remains available", async ({
  page,
}) => {
  await load(
    page,
    "visual.ccnb",
    JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: [
        { kind: "markdown", source: "# Measurements" },
        { kind: "declarations", source: "int offset=2;" },
        {
          kind: "code",
          source: 'printf("%d",offset);',
          output: { text: "2", series: [] },
        },
      ],
    }),
  );
  await edit(page);
  const cells = field(page, "Source cell");
  await expect(cells.locator("option")).toHaveCount(2);
  await cells.selectOption({ label: "Cell 3 · code" });
  await button(page, "Inspect Print").click();
  await button(page, "Replace Value 1").click();
  await button(page, "Add Number").click();
  await field(page, "Value").fill("5");
  await expect(cells).toBeDisabled();
  await button(page, "Review code").click();
  await expect(generated(page)).toHaveText('printf("%d",5);');
  await button(page, "Apply to code").click();
  await expect(
    page.getByRole("heading", { name: "Measurements" }),
  ).toBeVisible();
  await expect(page.locator(".cm-content").first()).toContainText(
    "int offset=2;",
  );
  await expect(page.locator(".cm-content").last()).toContainText(
    'printf("%d",5);',
  );
  await expect(page.locator(".output pre")).toHaveText("2");
});
