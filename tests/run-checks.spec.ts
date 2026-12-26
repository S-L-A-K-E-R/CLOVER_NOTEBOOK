import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { openExamples } from "./examples";

test.describe.configure({ timeout: 120_000 });
const slow = { timeout: 60_000 };

async function openProject(page: Page, files: Record<string, string>) {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles({
    name: "project.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(
      zipSync(
        Object.fromEntries(
          Object.entries(files).map(([path, text]) => [path, strToU8(text)]),
        ),
      ),
    ),
  });
  await page.getByRole("button", { name: "Open new workspace" }).click();
}
const open = (page: Page, path: string) =>
  page
    .locator(".file-row")
    .filter({ has: page.getByTitle(path, { exact: true }) })
    .click();
const checks = (page: Page) =>
  page.locator(".top").getByRole("button", { name: "Run with checks" });
const run = (page: Page) => page.keyboard.press("F8");
const problems = (page: Page) => page.locator(".problems > button");
const terminal = (page: Page) => page.locator(".console");

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("a run with checks stops at a mistake and shows its line", async ({
  page,
}) => {
  await openProject(page, {
    "main.c": `#include "list.h"
#include <stdio.h>
#include <stdlib.h>
int main(void) {
  int *list = malloc(3 * sizeof *list);
  fill(list, 4);
  puts("filled");
  free(list);
}
`,
    "list.h": "void fill(int *list, int count);\n",
    "list.c": `#include "list.h"
void fill(int *list, int count) {
  for (int i = 0; i < count; i++)
    list[i] = i;
}
`,
  });
  await open(page, "main.c");
  await run(page);
  await expect(terminal(page)).toContainText("filled", slow);

  await checks(page).click();
  await expect(checks(page)).toHaveAttribute("aria-pressed", "true");
  await run(page);
  await expect(problems(page)).toHaveText(
    [
      /list\.c:4:\d+Wrote to byte 12 of allocated memory, which has bytes 0 to 11\./,
      /main\.c:5:\d+The memory was allocated here\./,
      /main\.c:6:\d+Called from main\(\)/,
    ],
    slow,
  );
  await problems(page).first().click();
  await expect(page.locator(".tab.current")).toContainText("list.c");
  await expect(page.locator(".cm-lintRange-error")).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("button", { name: "Terminal", exact: true })
    .click();
  await expect(terminal(page)).toContainText("main.c:6: Called from main()");
  await expect(terminal(page)).not.toContainText("exited with code");
});

test("a run with checks tells about memory that was never freed", async ({
  page,
}) => {
  await openProject(page, {
    "main.c":
      "#include <stdlib.h>\nint main(void) {\n  int *lost = malloc(40);\n  lost[0] = 1;\n  return 0;\n}\n",
  });
  await open(page, "main.c");
  await checks(page).click();
  await run(page);
  await expect(terminal(page)).toContainText(
    "main.c:3: Memory allocated here was never freed. Blocks: 1, bytes: 40.",
    slow,
  );
  await expect(page.getByTitle("Problems")).toHaveText("01");
});

const correct = `#include <algorithm>
#include <exception>
#include <iostream>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>
struct Shape { virtual ~Shape() = default; virtual int area() const = 0; };
struct Square : Shape { int side; Square(int s) : side(s) {} int area() const override { return side * side; } };
static int risky(int n) {
  int here[8] = {n};
  if (n == 0) throw std::runtime_error("deep");
  return risky(n - 1) + here[0];
}
int main() {
  std::vector<std::unique_ptr<Shape>> shapes;
  for (int i = 0; i < 20; i++) shapes.push_back(std::make_unique<Square>(i));
  int sum = 0;
  for (auto &shape : shapes) sum += shape->area();
  std::map<std::string, std::vector<int>> names;
  for (int i = 0; i < 50; i++) names["a rather long name " + std::to_string(i % 7)].push_back(i);
  for (int i = 0; i < 3; i++)
    try { risky(20); } catch (const std::exception &error) { std::cout << error.what() << " "; }
  std::thread other([&] { int local[4] = {1, 2, 3, 4}; for (int &x : local) sum += x; });
  other.join();
  Square *many = new Square[3]{1, 2, 3};
  sum += many[2].area();
  delete[] many;
  std::cout << sum << " " << names.size() << std::endl;
}
`;
test("a run with checks works in C++", async ({ page }) => {
  await openProject(page, {
    "right.cpp": correct,
    "vector.cpp":
      "#include <vector>\nint main() {\n  std::vector<int> v = {1, 2, 3};\n  v.reserve(9);\n  int *p = v.data();\n  return p[5];\n}\n",
    "value.cpp":
      "static int size(int n) {\n  if (n > 5) return 1;\n}\nint main(int argc, char **) {\n  return size(argc);\n}\n",
    "member.cpp":
      "struct Node { int value; Node *next; int last() { return next->value; } };\nint main() {\n  Node only{1, nullptr};\n  return only.last();\n}\n",
  });
  await checks(page).click();
  await open(page, "right.cpp");
  await run(page);
  await expect(terminal(page)).toContainText("deep deep deep 2489 7", slow);
  await expect(terminal(page)).toContainText("exited with code 0");
  await expect(page.getByTitle("Problems")).toHaveText("00");

  await open(page, "vector.cpp");
  await run(page);
  await expect(problems(page).first()).toContainText(
    "Used an element that this container does not have.",
    slow,
  );
  await expect(problems(page).first()).toContainText("vector.cpp:6");
  await open(page, "value.cpp");
  await run(page);
  await expect(problems(page).first()).toContainText(
    "The function ended without returning a value.",
    slow,
  );
  await open(page, "member.cpp");
  await run(page);
  await expect(problems(page).first()).toContainText(
    /member\.cpp:1:\d+Used a null pointer to Node\./,
    slow,
  );
});

test("a run with checks works in C23 and in a notebook", async ({ page }) => {
  await openExamples(page);
  await checks(page).click();
  // The example notebook has no mistakes.
  await page.keyboard.press("F8");
  await expect(
    page.getByTitle(/^Last successful execution/).last(),
  ).toBeVisible(slow);
  const cell = page.locator(".editor.mini .cm-content").first();
  await cell.click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText(
    "int few[2] = {0}, *start = few;\nstart[2] = 1;\n",
  );
  await page.keyboard.press("Control+Enter");
  await expect(problems(page).first()).toContainText(
    "Wrote to byte 8 of few, which has bytes 0 to 7.",
    slow,
  );
});
