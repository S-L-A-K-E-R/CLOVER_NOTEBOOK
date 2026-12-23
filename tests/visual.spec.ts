import { readFile } from "node:fs/promises";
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

async function newBoard(page: Page, name: string) {
  await page.keyboard.press("Control+Alt+n");
  const file = field(page, "File name");
  const blocks = page.getByRole("checkbox", {
    name: "Start with blocks in an empty file",
  });
  await expect(blocks).not.toBeChecked();
  await file.fill("data.json");
  await expect(blocks).toHaveCount(0);
  await file.fill(name);
  await blocks.check();
  await button(page, "Create").click();
  await expect(dialog(page)).toBeVisible();
  await expect(page.locator(".tab.current")).toContainText(name);
  await expect(page.locator(".cm-content")).toHaveText("");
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
  await newBoard(page, "empty.c");
  await click("Add Main");
  await click("Add Variable");
  await field(page, "Name").fill("answer");
  await click("Add Operation");
  await field(page, "Operator").selectOption("*");
  await field(page, "Left").fill("6");
  await field(page, "Right").fill("7");
  await click("Review code");
  await expect(button(page, "Apply to code")).toBeDisabled();
  await expect(button(page, "Download code")).toBeDisabled();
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
  const versions = page.locator(".history-steps").getByRole("button", {
    name: /^Edited visually in empty\.c/,
  });
  await expect(versions).toHaveCount(2);
  await versions.first().click();
  await expect(page.locator(".cm-content")).toContainText("6 * 8");
  await versions.last().click();
  await expect(page.locator(".cm-content")).toContainText("6 * 7");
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
  const pending = page.waitForEvent("download");
  await click("Download code");
  const copy = await pending;
  expect(copy.suggestedFilename()).toBe("measure.cpp");
  expect(await readFile(await copy.path(), "utf8")).toBe(
    original.replace("* 2", "* 7"),
  );
  await expect(page.locator(".cm-content")).toContainText("return n * 2;");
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

test("make and call a helper from the palette with named parameters, without entering source", async ({
  page,
}) => {
  const click = (name: string) => button(page, name).click();
  await load(page, "helper.c", "");
  await edit(page);
  await click("Add Main");
  await click("Up one board");
  await click("Add Function");
  await field(page, "Name").fill("twice");
  await field(page, "Parameter 1 name").fill("amount");
  await click("Connect Value of Return");
  await click("Add Operation");
  await field(page, "Operator").selectOption("*");
  await field(page, "Right").fill("2");
  await click("Replace Left");
  await click("Add amount");
  await click("Up one board");
  await click("Open Body of main()");
  await click("Add Print number");
  await click("Replace Value 1");
  await click("Add twice()");
  await click("Inspect twice()");
  await expect(inspect(page).getByTitle("Inspect Argument 1")).toContainText(
    "amount",
  );
  await field(page, "Argument 1").fill("21");
  await click("Open twice definition");
  await expect(field(page, "Parameter 1 name")).toHaveValue("amount");
  await expect(button(page, "Inspect Multiply")).toBeVisible();
  await click("Review code");
  await expect(generated(page)).toContainText("int twice(int amount)");
  await expect(generated(page)).toContainText("return (amount * 2);");
  await expect(generated(page)).toContainText('printf("%d\\n", twice(21));');
  await click("Apply to code");
  await page.keyboard.press("F8");
  await expect(page.locator(".terminal")).toContainText("42");
});

test("append values and variable wires to a list, rearrange the items and retain the layout through review", async ({
  page,
}) => {
  await load(
    page,
    "array.c",
    "int main(void){\n  int offset=4;\n  int items[]={1, 2};\n  return 0;\n}\n",
  );
  await edit(page);
  await button(page, "Output of offset").dragTo(
    button(page, "Connect new list item"),
  );
  await expect(field(page, "Item 3")).toHaveValue("offset");
  await button(page, "Add Number").dragTo(button(page, "Inspect List"));
  await field(page, "Item 4").fill("6");
  await button(page, "Move item 4 up").click();
  await button(page, "Remove item 1").click();
  const list = button(page, "Inspect List");
  await list.press("Shift+ArrowLeft");
  const x = (await list.boundingBox())!.x;
  await button(page, "Review code").click();
  await expect(generated(page)).toContainText("int items[]={2, 6, offset};");
  await button(page, "Back to blocks").click();
  await expect
    .poll(async () => (await list.boundingBox())!.x)
    .toBeCloseTo(x, 0);
  await button(page, "Inspect offset").click();
  await field(page, "Name").fill("delta");
  await button(page, "Review code").click();
  await expect(generated(page)).toContainText("int items[]={2, 6, delta};");
});

test("build C++ stream output and a range loop using only blocks", async ({
  page,
}) => {
  const click = (name: string) => button(page, name).click();
  await newBoard(page, "fresh.cpp");
  await click("Add Main");
  await click("Add For each");
  await button(page, "Add Print number").dragTo(
    button(page, "Open Body of For each · item"),
  );
  await click("Inspect Start · For each · item");
  await field(page, "Name").fill("entry");
  await click("Review code");
  await expect
    .poll(() => generated(page).textContent())
    .toBe(
      '#include <iostream>\nint main() {\n    int items[] = {1, 2, 3};\n    for (const auto& entry : items) {\n        std::cout << entry << "\\n";\n    }\n    return 0;\n}\n',
    );
  await click("Apply to code");
  await edit(page);
  await click("Open Body of For each · entry");
  await click("Inspect std::cout");
  await expect(field(page, "Value 1")).toHaveValue("entry");
});

test.describe("touch boards", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("switch between blocks and properties on a phone and pinch to zoom", async ({
    page,
  }) => {
    const tap = (name: string) => button(page, name).tap();
    await load(page, "phone.c", "");
    await edit(page);
    await tap("Add Main");
    await tap("Blocks");
    await tap("Add Print text");
    await field(page, "Text").fill("Touch");
    const stage = page.getByRole("region", { name: "Programming board" });
    const zoom = button(page, "Reset zoom");
    const before = parseInt(await zoom.innerText());
    const area = (await stage.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const points = (d: number) =>
      [1, -1].map((sign, i) => ({
        id: i + 1,
        x: area.x + area.width / 2 + d * sign,
        y: area.y + 80,
      }));
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points(25),
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: points(55),
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(async () => parseInt(await zoom.innerText()))
      .toBeGreaterThan(before);
    await tap("Fit board");
    await tap("Review code");
    await expect(generated(page)).toContainText('puts("Touch");');
    await tap("Apply to code");
    await expect(page.locator(".cm-content")).toContainText('puts("Touch");');
  });
});
