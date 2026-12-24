import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { translatedLanguages } from "../src/i18n/languages.ts";
import { decodeNotebook, serialize } from "../src/model.ts";
import {
  newTutorial,
  readTutorial,
  tutorialName,
  withCode,
} from "../src/tutorial/tutorial.ts";

const short = (markdown: string) =>
  readTutorial(markdown).map(({ kind, source }) => [kind, source]);

test("marked blocks become cells and other blocks stay in the notes", () => {
  assert.deepEqual(
    short(
      [
        "# Title",
        "Text",
        "```c cell",
        "int a;",
        "",
        "# include <math.h>",
        "```",
        "```c",
        "# not a heading",
        "```",
        "## Next",
        "```c declarations",
        "int b;",
        "```",
      ].join("\r\n"),
    ),
    [
      ["markdown", "# Title\nText"],
      ["code", "int a;\n\n# include <math.h>"],
      ["markdown", "```c\n# not a heading\n```"],
      ["markdown", "## Next"],
      ["declarations", "int b;"],
    ],
  );
});

test("the tutorial starts with a normal cell and can be saved", () => {
  const text = readFileSync("src/tutorial/getting-started.md", "utf8");
  const file = newTutorial(tutorialName, text);
  const kinds = file.cells!.map(({ kind }) => kind);
  assert.deepEqual(kinds.slice(0, 2), ["markdown", "code"]);
  assert.ok(kinds.includes("declarations"));
  // No block was left open or misspelled.
  for (const { source } of file.cells!)
    assert.doesNotMatch(source, /```c (cell|decl)/);
  assert.deepEqual(
    decodeNotebook(serialize(file)).cells.map(({ source }) => source),
    file.cells!.map(({ source }) => source),
  );
});

test("every translation of the tutorial has the same parts", () => {
  const english = readFileSync("src/tutorial/getting-started.md", "utf8");
  const parts = (text: string) => ({
    kinds: readTutorial(text).map(({ kind }) => kind),
    code: text.match(/^```[^]*?^```$/gm),
    headings: text.match(/^#+(?= )/gm),
    names: [...new Set(text.match(/`[^`\n]+`/g))].sort(),
  });
  for (const language of translatedLanguages) {
    const file = `src/tutorial/translations/${language}.md`;
    const text = withCode(english, readFileSync(file, "utf8"));
    assert.deepEqual(parts(text), parts(english), language);
    assert.doesNotMatch(text, /^@$|^undefined$/m, language);
  }
});

test("the tutorial names buttons as the interface does", () => {
  const names = ["Declarations", "Libraries", "Restart session"];
  names.push("Free||execution mode", "Top to bottom", "Get started", "Code");
  for (const language of translatedLanguages) {
    const read = (file: string) => readFileSync(file, "utf8");
    const text = read(`src/tutorial/translations/${language}.md`);
    const catalog = JSON.parse(read(`src/i18n/catalogs/${language}.json`));
    for (const name of names)
      assert.ok(text.includes(`**${catalog[name]}**`), `${language}: ${name}`);
  }
});
