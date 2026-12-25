import { expect, test, type Page } from "@playwright/test";
import { skipSetup } from "./examples";

const console_ = (page: Page) => page.locator(".console");
const suggestions = (page: Page) =>
  page.locator(".cm-tooltip-autocomplete[role], .cm-tooltip-autocomplete");

/** Opens these files, the last one in front. */
async function open(page: Page, files: Record<string, string>) {
  await page.goto("./");
  await add(page, files);
}
async function add(page: Page, files: Record<string, string>) {
  await page.locator('input[type="file"]').setInputFiles(
    Object.entries(files).map(([name, value]) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(value),
    })),
  );
  await expect(page.locator(".tab.current")).toContainText(
    Object.keys(files).at(-1)!,
  );
}
async function edit(page: Page, code: string) {
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(code);
}
async function runTool(page: Page, name: string) {
  await page.getByRole("button", { name: "Run options" }).click();
  await page.getByText(name, { exact: true }).click();
}

test("a C++ project runs with input, several files, exceptions and the standard library", async ({
  page,
}) => {
  await open(page, {
    "shape.hpp": `#pragma once
#include <string>
namespace shapes {
class Shape {
 public:
  virtual ~Shape() = default;
  virtual double area() const = 0;
  std::string label() const;
};
class Square : public Shape {
  double side;
 public:
  explicit Square(double side);
  double area() const override;
};
}
`,
    "shape.cpp": `#include "shape.hpp"
#include <stdexcept>
std::string shapes::Shape::label() const { return "area " + std::to_string(static_cast<int>(area())); }
shapes::Square::Square(double side) : side(side) {
  if (side < 0) throw std::invalid_argument("negative side");
}
double shapes::Square::area() const { return side * side; }
`,
    "main.cpp": `#include <algorithm>
#include <iostream>
#include <map>
#include <memory>
#include <print>
#include <vector>
#include "shape.hpp"

int main() {
  int side;
  while (std::cin >> side) {
    try {
      std::unique_ptr<shapes::Shape> shape = std::make_unique<shapes::Square>(side);
      std::cout << shape->label() << std::endl;
    } catch (const std::exception &error) {
      std::cout << "caught: " << error.what() << std::endl;
      break;
    }
  }
  std::vector<int> list{3, 1, 2};
  std::ranges::sort(list);
  std::map<std::string, int> ages{{"Ada", 36}};
  std::println("{} {}", list, ages);
}
`,
  });
  await expect(page.locator(".top")).toContainText("C++23");
  await expect(
    page.locator(".cm-content .tok-keyword, .cm-line span").first(),
  ).toBeVisible();
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText(
    "Linked automatically · main.cpp, shape.cpp",
  );
  const input = page.getByLabel("Program input");
  await input.fill("4");
  await input.press("Enter");
  await expect(console_(page)).toContainText("area 16");
  await input.fill("-1");
  await input.press("Enter");
  await expect(console_(page)).toContainText("caught: negative side");
  await expect(console_(page)).toContainText('[1, 2, 3] {"Ada": 36}');
  await expect(console_(page)).toContainText("exited with code 0");
});

test("the standard of C++ is chosen beside Run and kept apart from the one of C", async ({
  page,
}) => {
  await open(page, {
    "both.c": "int main(void) { return 0; }",
    "main.cpp":
      '#include <cstdio>\nint main() { std::printf("version %ld\\n", (long)__cplusplus); }',
  });
  const standard = page.locator(".top").getByRole("button", {
    name: "C++ standard",
  });
  for (const [name, version] of [
    ["C++98", "199711"],
    ["C++11", "201103"],
    ["C++14", "201402"],
    ["C++17", "201703"],
    ["C++20", "202002"],
    ["C++23", "202302"],
    ["C++26", "202400"],
  ]) {
    await standard.click();
    await page
      .getByRole("menuitem", { name })
      .or(page.locator(".menu button", { hasText: name }))
      .first()
      .click();
    await expect(standard).toContainText(name);
    await page.keyboard.press("F8");
    await expect(console_(page)).toContainText(`version ${version}`);
  }
  await expect(page.locator(".saved")).toContainText("Saved locally");
  await page.reload();
  await expect(standard).toContainText("C++26");
  await page
    .locator(".tab", { hasText: "both.c" })
    .locator("button")
    .first()
    .click();
  await expect(
    page.locator(".top").getByRole("button", { name: "C standard" }),
  ).toBeVisible();
});

test("problems of C++ are explained: the compiler, the linker and exceptions", async ({
  page,
}) => {
  await open(page, { "main.cpp": "int main() { int x = nothing; }" });
  await page.keyboard.press("F8");
  const problems = page.locator(".problems");
  await expect(problems).toContainText("nothing");
  await edit(
    page,
    "namespace shop { int price(int); }\nint main() { return shop::price(3); }",
  );
  await page.keyboard.press("F8");
  await expect(problems).toContainText("shop::price(int)");
  await edit(
    page,
    `#include <stdexcept>
void check(int n) {
  if (n > 2) throw std::runtime_error("too many");
}
int main() {
  check(3);
}`,
  );
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("too many");
  await expect(console_(page)).toContainText("nothing caught an exception");
});

test("exit, limits and waiting behave in C++ as on a desktop", async ({
  page,
}) => {
  await open(page, {
    "ending.cpp": `#include <condition_variable>
#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <mutex>
using namespace std;
struct Loud { ~Loud() { cout << "destroyed" << endl; } };
void leave() noexcept { Loud local; exit(7); }
int main() {
  mutex lock;
  unique_lock guard(lock);
  condition_variable changed;
  bool late = changed.wait_for(guard, chrono::milliseconds(20)) == cv_status::timeout;
  filesystem::create_directory("data");
  cout << late << filesystem::create_directory("data") << filesystem::canonical("data/..") << endl;
  try { leave(); } catch (...) { cout << "caught" << endl; }
}
`,
  });
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("exited with code 7");
  await expect(console_(page)).toContainText('10"/"');
  await expect(console_(page)).not.toContainText(/destroyed|caught|stopped/);
  await edit(
    page,
    `#include <iostream>
int main() {
  try { for (;;) std::cout << "too much output "; } catch (...) { return 3; }
}
`,
  );
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("Output stopped at 512 KiB");
});

test("a C file with C++ in it can become a C++ file, and stays C if you like", async ({
  page,
}) => {
  await open(page, {
    "app.cpp": "int taken;\n",
    "app.c": "int main(void) { return 0; }\n",
  });
  const rename = page.getByRole("button", { name: "Rename to app-2.cpp" });
  await expect(page.locator(".cm-content")).toContainText("return 0");
  await expect(rename).toHaveCount(0);
  await edit(
    page,
    '#include <iostream>\nint main() { std::cout << "moved"; }\n',
  );
  await rename.click();
  await expect(page.locator(".tab.current")).toContainText("app-2.cpp");
  await expect(rename).toHaveCount(0);
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("moved");

  await add(page, { "old.c": "class Shape {\n};\n" });
  await expect(
    page.getByText("This looks like C++, but the name makes it C."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Keep it in C" }).click();
  await edit(page, "class Shape {\n};\nclass Square : Shape {\n};\n");
  // Longer than the pause after which the file is read again.
  await page.waitForTimeout(700);
  await expect(page.getByRole("button", { name: /Rename to/ })).toHaveCount(0);
});

test("completion in C++ knows members, namespaces and headers", async ({
  page,
}) => {
  await open(page, { "main.cpp": "" });
  await edit(
    page,
    `#include <vector>
struct Point { int across; int down() const { return 1; } private: int secret; };
int main() {
  std::vector<int> list;
  Point point;
  `,
  );
  await page.keyboard.type("list.");
  await expect(suggestions(page)).toContainText("push_back");
  await expect(suggestions(page)).not.toContainText("operator");
  await page.keyboard.type("push_b");
  await page.keyboard.press("Tab");
  await page.keyboard.insertText("(3); point");
  await page.keyboard.type(".");
  await expect(suggestions(page)).toContainText("across");
  await expect(suggestions(page)).toContainText("down");
  await expect(suggestions(page)).not.toContainText("secret");
  await page.keyboard.press("Escape");
  await page.keyboard.insertText("across = 1;\n  std");
  await page.keyboard.type("::unordered_ma");
  await expect(suggestions(page)).toContainText("unordered_map");
  await page.keyboard.press("Tab");
  await expect(page.locator(".cm-content")).toContainText(
    "#include <unordered_map>",
  );
  await expect(page.locator(".cm-content")).toContainText("std::unordered_map");
  await page.keyboard.insertText("<int, int> table; return table.size(); }");
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("exited with code 0");
});

test("parameters in C++: methods, constructors, defaults and several forms", async ({
  page,
}) => {
  await open(page, {
    "main.cpp": `#include <string>
struct Point {
  Point(int x, double y = 2);
  void move(const std::string &where, int times = 1) const;
};
int main() {
  std::string text("a");
  Point p(1, 2);
  p.move("home", 3);
  text.replace(0, 1, "b");
}
`,
  });
  const tip = page.locator(".cm-signature");
  const editor = page.locator(".cm-content").first();
  // Puts the caret behind a text and asks for its parameters.
  async function ask(line: number, after: string) {
    await editor.locator(".cm-line").nth(line).click();
    await page.keyboard.press("Home");
    const text = await editor.locator(".cm-line").nth(line).innerText();
    const steps = text.indexOf(after) + after.length - text.search(/\S/);
    for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Control+Shift+Space");
  }
  await ask(8, '"home", ');
  await expect(tip).toHaveText(
    "void move(const std::string &where, int times = 1)",
    { timeout: 60_000 },
  );
  await expect(tip.locator("strong")).toHaveText("int times = 1");
  await page.keyboard.press("Escape");
  await ask(7, "p(1, ");
  await expect(tip.locator("strong").first()).toHaveText("double y = 2");
  await page.keyboard.press("Escape");
  await ask(9, "replace(");
  await expect(tip.locator("div")).toHaveCount(6);
  await expect(tip).toContainText("more functions with this name");
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);

  // Ctrl on a name also labels the arguments.
  await editor.getByText("move").last().hover();
  await page.keyboard.down("Control");
  await expect(page.locator(".cm-parameter-hint")).toHaveText([
    "where:",
    "times:",
  ]);
  await page.keyboard.up("Control");
  await expect(tip).toHaveCount(0);

  // A notebook asks about the cells before as well.
  await add(page, {
    "calls.cppcnb": JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      language: "c++",
      cells: [
        {
          kind: "declarations",
          source: "struct Lamp { void dim(int percent, bool slowly); };",
        },
        { kind: "code", source: "Lamp lamp;\nlamp.dim(20, true);" },
      ],
    }),
  });
  await page.locator(".cm-content").last().locator(".cm-line").last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Control+Shift+Space");
  await expect(tip).toHaveText("void dim(int percent, bool slowly)");
  await expect(tip.locator("strong")).toHaveText("bool slowly");
});

test("completion works inside of a header of C++, also when it ends in .h", async ({
  page,
}) => {
  await open(page, { "main.cpp": "int main() {}", "list.h": "" });
  await edit(
    page,
    "#pragma once\n#include <string>\nclass Person {\n  std::string name;\n  auto length() { return name",
  );
  await page.keyboard.type(".");
  await expect(suggestions(page)).toContainText("append");
  await expect(suggestions(page)).toContainText("at");
});

const analyzed = `#include <iostream>
#include <vector>
struct Stack {
  std::vector<int> items;
  void push(int item) { items.push_back(item); }
  int unused() { return 1; }
};
int check(int n) {
  if (n > 2) throw n;
  return n;
}
int main() {
  Stack stack;
  std::vector<int> seen;
  for (int i = 1; i < 5; i++) {
    try {
      stack.push(check(i));
      seen.push_back(i);
    } catch (int bad) {
      std::cout << "bad " << bad << std::endl;
      break;
    }
  }
  return 0;
}
`;

test("coverage, the profiler, variables and the visualizer work in C++", async ({
  page,
}) => {
  await open(page, { "main.cpp": analyzed });
  await runTool(page, "Run with coverage");
  await expect(page.locator(".cm-coverage.missed")).toContainText("unused");
  await expect(
    page.locator(".cm-coverage.covered", { hasText: "break;" }),
  ).toBeVisible();

  await runTool(page, "Profile execution");
  await expect(page.locator(".profile-report")).toContainText("Stack::push");
  await expect(page.locator(".profile-report")).toContainText("check");

  await page.getByRole("button", { name: "Variables", exact: true }).click();
  const watches = page.locator(".watches");
  await watches.getByRole("checkbox").check();
  await page.locator(".run button").first().click();
  await expect(watches).toContainText("[1, 2]");
  await watches.getByRole("textbox").fill("seen[1]");
  await watches.getByRole("textbox").press("Enter");
  await expect(
    watches.locator(".watch-row", { hasText: "seen[1]" }),
  ).toContainText("2");

  await runTool(page, "Visualize execution");
  const slider = page.getByLabel("Execution step", { exact: true });
  await expect(slider).toBeVisible();
  await expect(page.locator(".viz-line")).toContainText("main()");
  const last = Number(await slider.getAttribute("max"));
  const lines: string[] = [];
  for (let step = 1; step <= last; step++) {
    await slider.fill(String(step));
    lines.push((await page.locator(".viz-line").textContent())!);
  }
  const text = lines.join("\n");
  expect(text).toContain("throw n;");
  expect(text).toContain("catch (int bad)");
  await expect(page.locator(".viz-vars")).toContainText("seen");
});

test("a new C++ file starts with a program, an outline and a formatter of its own", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "New C++ file" }).click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await skipSetup(page);
  await expect(page.locator(".tab.current")).toContainText("untitled.cpp");
  await expect(page.locator(".cm-content")).toContainText(
    "#include <iostream>",
  );
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("exited with code 0");
  await edit(
    page,
    "class A{public:int f()const{return 1;}\ntemplate<class T>T g(T x){return x;}};\nint main(){return A().f()-1;}",
  );
  await page.locator(".outline-title").click();
  await expect(page.locator(".outline")).toContainText("A::f()");
  await page.locator(".cm-content").click();
  await page.keyboard.press("Shift+Alt+f");
  await expect(page.locator(".cm-content")).toContainText(
    "int f() const { return 1; }",
  );
});

test("a C++ notebook keeps its objects between cells and is saved as C++", async ({
  page,
}) => {
  const bad = "int broken(int x) { return x; }";
  await open(page, {
    "demo.ccnb": JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      language: "c++",
      cells: [
        {
          kind: "declarations",
          source:
            'template <class T> T twice(T x) { return x + x; }\nstruct Loud { ~Loud() { std::cout << "gone" << std::endl; } };',
        },
        {
          kind: "code",
          source:
            '#include <vector>\nstd::vector<int> list{1, 2};\nLoud loud;\nstd::cout << "first " << twice(21) << std::endl;',
        },
        {
          kind: "code",
          source:
            'list.push_back(3);\nstd::cout << "size " << list.size() << std::endl;',
        },
        { kind: "code", source: bad },
      ],
    }),
  });
  const cells = page.locator(".cell");
  const run = async (index: number) => {
    await cells.nth(index).locator(".cm-content").click();
    await page.keyboard.press("Control+Enter");
  };
  const language = page.getByRole("group", {
    name: "Language of the notebook",
  });
  await expect(language.getByRole("button", { name: "C++" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("contentinfo")).toContainText("C++ Notebook");
  await run(0);
  await expect(cells.nth(0).locator(".cell-gutter")).toContainText("1");
  await run(1);
  await expect(cells.nth(1)).toContainText("first 42");
  await run(2);
  await expect(cells.nth(2)).toContainText("size 3");
  await run(2);
  await expect(cells.nth(2)).toContainText("size 4");
  await expect(cells.nth(2)).not.toContainText("gone");
  await expect(cells.nth(2)).not.toContainText("first");
  await run(3);
  await page
    .getByRole("tab", { name: /Problems/ })
    .or(page.getByRole("button", { name: /^Problems/ }))
    .first()
    .click();
  await expect(page.locator(".format-hint")).toContainText("Declarations cell");

  // As a whole program, the objects are destroyed at its end.
  await page.getByRole("button", { name: /^Notebook execution mode/ }).click();
  await page.getByRole("button", { name: "Top to bottom" }).click();
  await run(2);
  await expect(cells.nth(2)).toContainText("gone");

  await language.getByRole("button", { name: "C", exact: true }).click();
  await expect(page.getByRole("contentinfo")).toContainText("C Notebook");
  await expect(page.locator(".tab.current")).toContainText(/\.ccnb/);
  await run(1);
  await expect(cells.nth(0)).toContainText("unknown type name 'template'");
});

test("a new notebook asks for its language and offers what C++ has", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "New notebook" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("File name")).toHaveValue("untitled.ccnb");
  await dialog.getByRole("button", { name: "C++", exact: true }).click();
  await expect(dialog.getByLabel("File name")).toHaveValue("untitled.cppcnb");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await skipSetup(page);
  await expect(page.getByRole("contentinfo")).toContainText("C++ Notebook");
  await edit(page, 'std::string name = "Ada";\nstd::cout << name.siz');
  await page.keyboard.press("Control+Space");
  await expect(suggestions(page)).toContainText("size");
  await page.keyboard.press("Escape");
  await page.keyboard.insertText("e();");
  await page.keyboard.press("F8");
  await expect(page.locator(".cell").first().locator(".output")).toContainText(
    "3",
  );
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("contentinfo")).toContainText("C++ Notebook");

  // The language, the name and the results change together.
  const language = page.getByRole("group", {
    name: "Language of the notebook",
  });
  await language.getByRole("button", { name: "C", exact: true }).click();
  await expect(page.locator(".tab.current")).toContainText("untitled.ccnb");
  await expect(page.getByRole("contentinfo")).toContainText("C Notebook");
  await language.getByRole("button", { name: "C++", exact: true }).click();
  await expect(page.locator(".tab.current")).toContainText("untitled.cppcnb");
  await page.keyboard.press("F8");
  await expect(page.locator(".cell").first().locator(".output")).toContainText(
    "3",
  );
});

test.describe("in Tokyo", () => {
  test.use({ timezoneId: "Asia/Tokyo" });
  test("a C++ program knows the time zone of the browser and all others", async ({
    page,
  }) => {
    await open(page, {
      "zones.cpp": `#include <chrono>
#include <iostream>
#include <sstream>
using namespace std::chrono;
int main() {
  sys_seconds evening;
  std::istringstream("24.12.2026 18:05 +0100") >> parse("%d.%m.%Y %R %z", evening);
  std::cout << current_zone()->name() << '\\n';
  for (auto zone : {current_zone()->name(), std::string_view("America/New_York")})
    std::cout << zoned_time(zone, evening) << '\\n';
}
`,
    });
    await page.keyboard.press("F8");
    await expect(console_(page)).toContainText(
      /Asia\/Tokyo\n2026-12-25 02:05:00 JST\n2026-12-24 12:05:00 EST/,
    );
  });
});

test("files remember when they changed, also when a notebook replays its cells", async ({
  page,
}) => {
  const program = `#define _GNU_SOURCE
#include <sys/stat.h>
#include <stdio.h>
#include <time.h>
int main(void) {
  struct stat before, after;
  FILE *file = fopen("note.txt", "w");
  fputs("first", file);
  fclose(file);
  stat("note.txt", &before);
  time_t now = time(NULL);
  struct timespec wait = {0, 20000000};
  nanosleep(&wait, NULL);
  file = fopen("note.txt", "a");
  fputs(" second", file);
  fclose(file);
  stat("note.txt", &after);
  int later = after.st_mtim.tv_sec > before.st_mtim.tv_sec || after.st_mtim.tv_nsec > before.st_mtim.tv_nsec;
  printf("%s %s %d\\n", now - before.st_mtim.tv_sec <= 1 ? "just now" : "wrong", later ? "later" : "wrong", (int)after.st_nlink);
}
`;
  await open(page, { "times.c": program });
  await page.keyboard.press("F8");
  await expect(console_(page)).toContainText("just now later 1");

  await add(page, {
    "times.cppcnb": JSON.stringify({
      format: "clover-c-notebook",
      version: 1,
      cells: [
        {
          kind: "code",
          source: `#include <filesystem>
#include <fstream>
#include <iostream>
#include <thread>
namespace fs = std::filesystem;
fs::path place = fs::temp_directory_path() / "note.txt";
std::ofstream(place) << "first";
auto before = fs::last_write_time(place);`,
        },
        {
          kind: "code",
          source: `std::this_thread::sleep_for(std::chrono::milliseconds(20));
std::cout << (fs::last_write_time(place) == before ? "the same" : "wrong");`,
        },
        {
          kind: "code",
          source: `std::ofstream(place) << "second";
std::cout << (fs::last_write_time(place) > before ? "changed" : "wrong");`,
        },
      ],
    }),
  });
  const cells = page.locator(".cell");
  for (const [index, text] of ["", "the same", "changed"].entries()) {
    await cells.nth(index).locator(".cm-content").click();
    await page.keyboard.press("Control+Enter");
    await expect(cells.nth(index).locator(".cell-gutter")).toContainText(
      String(index + 1),
    );
    await expect(cells.nth(index)).toContainText(text);
  }
});
