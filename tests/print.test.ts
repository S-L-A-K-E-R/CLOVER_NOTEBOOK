import assert from "node:assert/strict";
import { test } from "node:test";
import { cell, defaults, newDoc, type Doc } from "../src/model.ts";
import { pageHtml } from "../src/print/draw.ts";
import {
  defaultPrintOptions,
  restorePrintOptions,
  type PrintOptions,
} from "../src/print/options.ts";
import { planPages, wrapLine, type Plan } from "../src/print/pages.ts";
import {
  languageOf,
  printableLines,
  readSection,
} from "../src/print/sections.ts";

const plan = (files: Doc[], options: Partial<PrintOptions> = {}) =>
  planPages(
    files.map((file) => readSection(file, 4)),
    { ...defaultPrintOptions, ...options },
    0.6,
  );
const titles = {
  title: "<Title>",
  subtitle: "",
  date: "today",
  mark: "",
  logo: "",
};
const html = (p: Plan) => p.pages.map((_, i) => pageHtml(p, i, titles));
const numbered = (count: number) =>
  Array.from({ length: count }, (_, i) => `int v${i};\n`).join("");

test("unknown saved print options fall back one by one", () => {
  assert.deepEqual(restorePrintOptions(undefined), defaultPrintOptions);
  assert.deepEqual(defaults.print, defaultPrintOptions);
  const { design, colors, textSize, border, author } = restorePrintOptions({
    design: "neon",
    colors: "dark",
    textSize: 400,
    border: false,
    author: "Ada",
  });
  assert.deepEqual(
    [design, colors, textSize, border, author],
    ["clover", "dark", 9, false, "Ada"],
  );
});

test("lines keep tab stops and show characters without a shape", () => {
  assert.deepEqual(printableLines("a\tb\n\tc\n", 4), ["a   b", "    c"]);
  assert.deepEqual(printableLines("x\u0001\ud800", 4), ["x\u2401\ufffd"]);
  assert.deepEqual(printableLines("\n\n", 4), ["", ""]);
  assert.equal(languageOf("a/Makefile"), "make");
  assert.equal(languageOf("a.b/list.H"), "h");
  assert.equal(languageOf("LICENSE"), "");
});

test("a long line continues without losing a character", () => {
  for (const text of [
    "    call(first, second, third, fourth, fifth);",
    "x".repeat(95),
    " ".repeat(60) + "end",
    "漢字".repeat(30) + "🍀🍀",
    "",
  ])
    for (const columns of [1, 2, 7, 20]) {
      const parts = wrapLine(text, columns);
      assert.equal(parts.map((p) => text.slice(p.from, p.to)).join(""), text);
      if (columns < 7) continue;
      for (const { from, to, indent } of parts) {
        const wide = [...text.slice(from, to)].reduce(
          (sum, c) => sum + (c > "\u1100" ? 2 : 1),
          indent,
        );
        assert.ok(wide <= columns, `${wide} in ${columns}`);
      }
    }
  const [first] = wrapLine("printf(one, two);", 14);
  assert.equal(first.to, "printf(one, ".length);
});

test("every line is printed once, and no page overflows", () => {
  const files = [
    newDoc("a.c", numbered(200)),
    newDoc("b.h", numbered(3)),
    newDoc("c.h", numbered(90)),
  ];
  for (const newPages of [true, false])
    for (const design of ["clover", "simple", "window", "listing"] as const)
      for (const landscape of [true, false]) {
        const p = plan(files, { newPages, design, landscape, contents: false });
        const lines: string[] = [];
        for (const page of p.pages) {
          assert.ok(page.kind === "code");
          let height = 16 * (page.segments.length - 1);
          for (const { section, rows, height: size } of page.segments) {
            height += size;
            for (const { line } of rows) lines.push(`${section}:${line}`);
          }
          // Margins, header and page number.
          assert.ok(height <= p.layout.height - 34 - 34 - 24 - 22 + 1e-6);
        }
        assert.equal(new Set(lines).size, 293);
        assert.equal(lines.length, 293);
      }
  assert.ok(
    plan(files).pages.length > plan(files, { newPages: false }).pages.length,
  );
});

test("the contents name the page on which each file starts", () => {
  const files = [
    newDoc("a.c", numbered(200)),
    newDoc("b.h", numbered(3)),
    newDoc("empty.txt", ""),
  ];
  const p = plan(files, { titlePage: true });
  assert.deepEqual(
    p.pages.slice(0, 3).map(({ kind }) => kind),
    ["title", "contents", "code"],
  );
  const pages = html(p);
  p.starts.forEach((start, i) => {
    assert.ok(pages[start].includes(`id="file-${i}"`));
    assert.ok(
      pages[1].includes(`href="#file-${i}"`) &&
        pages[1].includes(`<b>${start + 1}</b>`),
    );
  });
  assert.match(pages.at(-1)!, /Empty file/);
  assert.equal(plan([files[1]]).pages.length, 1);
  const many = Array.from({ length: 120 }, (_, i) => newDoc(`f${i}.h`, "x\n"));
  const listed = plan(many).pages.flatMap((page) =>
    page.kind === "contents" ? page.sections : [],
  );
  assert.deepEqual(listed, [...many.keys()]);
});

test("pages show colored, escaped code with its line numbers", () => {
  const file = newDoc(
    "<b>.c".replace(/[<>]/g, ""),
    '/* one\ntwo */\nif (a < b) s = "<i>";\n',
  );
  const [page] = html(plan([file]));
  assert.ok(page.includes('<span class="pl-c">/* one</span>'));
  assert.ok(page.includes('<span class="pl-c">two */</span>'));
  assert.ok(page.includes("&lt;i&gt;") && !page.includes("<i>"));
  assert.ok(page.includes("&lt;Title&gt;"));
  assert.ok(page.includes('data-number="3"'));
  const [plain] = html(
    plan([file], { lineNumbers: false, header: false, pageNumbers: false }),
  );
  assert.ok(!/data-number|<header|<footer/.test(plain));
});

test("a notebook prints its cells, notes and text output", () => {
  const file: Doc = {
    id: "n",
    name: "lab.ccnb",
    source: "",
    cells: [
      cell("markdown", "# Notes"),
      cell("markdown", ""),
      {
        ...cell("code", "int x = 3;"),
        output: { text: "x is 3\n", series: [] },
      },
      cell("code", ""),
    ],
  };
  const [page] = html(plan([file]));
  for (const text of ["# Notes", "Cell 3", "x is 3", "Output", "Cell 4"])
    assert.ok(page.includes(text), text);
  const empty = plan([{ ...file, cells: [cell("markdown", "")] }]);
  assert.equal(empty.pages.length, 1);
  const cells = Array.from({ length: 200 }, () => cell());
  assert.ok(plan([{ ...file, cells }]).pages.length < 10);
});

test("a picture ends where its code does, and paper does not", () => {
  const file = newDoc("a.c", numbered(3));
  assert.equal(plan([file]).pages[0].height, 841);
  assert.ok(plan([file], { format: "image" }).pages[0].height < 250);
});

test("a very large project is divided quickly", () => {
  const files = Array.from({ length: 1000 }, (_, i) =>
    newDoc(`f${i}.c`, numbered(200)),
  );
  const start = performance.now();
  assert.ok(plan(files).pages.length > 3000);
  assert.ok(performance.now() - start < 5000);
});
