import { expect, test, type Page } from "@playwright/test";

const header = `#pragma once
struct Shape {
  virtual ~Shape() = default;
  virtual double area() const = 0;
};
struct Circle : Shape {
  double r;
  explicit Circle(double r);
  double area() const override;
};
`;
const source = `#include "shape.hpp"
Circle::Circle(double r) : r(r) {}
double Circle::area() const { return 3 * r * r; }
`;
const main = `#include "shape.hpp"
#include <iostream>
#include <vector>
int main() {
  std::vector<Circle> all;
  all.emplace_back(2);
  for (const auto &one : all) std::cout << one.area() << " in all\\n";
  int area = 5;
  return area - 5;
}
`;

async function open(page: Page) {
  await page.goto("./");
  await page.locator('input[type="file"]').setInputFiles(
    Object.entries({
      "shape.hpp": header,
      "shape.cpp": source,
      "main.cpp": main,
    }).map(([name, value]) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(value),
    })),
  );
  await expect(page.locator(".tab.current")).toContainText("main.cpp");
}
/** Puts the caret in this word of the visible line that contains the text. */
async function caret(page: Page, line: string, word: string, steps = 1) {
  const row = page.locator(".cm-line", { hasText: line }).first();
  await row.click();
  await page.keyboard.press("Home");
  const text = await row.innerText();
  const from = text.length - text.trimStart().length;
  for (let i = from; i < text.indexOf(word) + steps; i++)
    await page.keyboard.press("ArrowRight");
}
const tab = (page: Page, name: string) =>
  page.locator(".tab", { hasText: name }).click();
const code = (page: Page) => page.locator(".cm-content").first();
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name });

test("rename changes a method in every file, and not a variable of that name", async ({
  page,
}) => {
  await open(page);
  await caret(page, "one.area()", "area");
  await page.keyboard.press("F2");
  const rename = dialog(page, "Rename symbol");
  await expect(rename).toContainText("area");
  await rename.getByRole("textbox").fill("surface");
  await rename.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(rename).toBeHidden();
  await expect(code(page)).toContainText("one.surface()");
  await expect(code(page)).toContainText("int area = 5;");
  await tab(page, "shape.cpp");
  await expect(code(page)).toContainText("Circle::surface() const");
  await tab(page, "shape.hpp");
  await expect(code(page)).toContainText("virtual double surface()");
  await expect(code(page)).toContainText("surface() const override");
  await tab(page, "main.cpp");
  await page.keyboard.press("F8");
  await expect(page.locator(".console")).toContainText("12 in all");
});

test("a name that does not work stays in the window with the reason", async ({
  page,
}) => {
  await open(page);
  await caret(page, "int area = 5", "area");
  await page.keyboard.press("F2");
  const rename = dialog(page, "Rename symbol");
  await rename.getByRole("textbox").fill("all");
  await rename.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(rename).toContainText("redefinition of 'all'");
  await page.keyboard.press("Escape");
  await expect(code(page)).toContainText("int area = 5;");

  await caret(page, "emplace_back", "emplace_back");
  await page.keyboard.press("F2");
  await expect(page.getByText(/may come from a library/)).toBeVisible();
});

test("references and definitions of a class and its methods", async ({
  page,
}) => {
  await open(page);
  await caret(page, "one.area()", "area");
  await page.keyboard.press("Shift+F12");
  const references = dialog(page, "Find references");
  await expect(references).toContainText("shape.cpp");
  await expect(references).toContainText("shape.hpp");
  await expect(references).not.toContainText("int area = 5");
  await page.keyboard.press("Escape");

  await caret(page, "one.area()", "area");
  await page.keyboard.press("F12");
  await expect(page.locator(".tab.current")).toContainText("shape.cpp");
  await caret(page, "Circle::area()", "Circle");
  await page.keyboard.press("F12");
  await expect(page.locator(".tab.current")).toContainText("shape.hpp");
});

test("a C++ notebook renames across its cells", async ({ page }) => {
  await page.goto("./");
  const cells = [
    "struct Lamp { int power; };",
    "Lamp lamp{3};",
    "lamp.power++;",
  ];
  await page.locator('input[type="file"]').setInputFiles({
    name: "lamps.cppcnb",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "clover-c-notebook",
        version: 1,
        language: "c++",
        cells: cells.map((text, i) => ({
          id: `cell-${i}`,
          kind: i ? "code" : "declarations",
          source: text,
        })),
      }),
    ),
  });
  await expect(page.locator(".cell")).toHaveCount(3);
  await caret(page, "lamp.power", "power");
  await page.keyboard.press("F2");
  const rename = dialog(page, "Rename symbol");
  await rename.getByRole("textbox").fill("watts");
  await rename.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(page.locator(".cell").nth(0)).toContainText("int watts;");
  await expect(page.locator(".cell").nth(2)).toContainText("lamp.watts");
});
