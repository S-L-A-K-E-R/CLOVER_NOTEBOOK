import assert from "node:assert/strict";
import test from "node:test";
import { Chunk } from "@codemirror/merge";
import { Text } from "@codemirror/state";
import { compareText } from "../src/editor/compareText.ts";
import { newLines } from "../src/editor/newLines.ts";
import { newDoc, cell } from "../src/model.ts";
import { comparedTexts } from "../src/repositories/compare.ts";

// Each change as the lines before and after it.
function changes(before: string, after: string) {
  const [a, b] = [before, after].map((text) => Text.of(text.split("\n")));
  return Chunk.build(a, b, { override: compareText }).map((chunk) => [
    a.sliceString(chunk.fromA, chunk.endA),
    b.sliceString(chunk.fromB, chunk.endB),
  ]);
}

test("changes are found as whole lines", () => {
  assert.deepEqual(changes("a\nb\n", "a\nb\n"), []);
  assert.deepEqual(changes("a\nb\nc\n", "a\nb\nnew\nc\n"), [["", "new"]]);
  assert.deepEqual(changes("a\nb\nc\n", "a\nc\n"), [["b", ""]]);
  assert.deepEqual(changes("a\nint b;\nc\n", "a\nint d;\nc\n"), [
    ["int b;", "int d;"],
  ]);
  assert.deepEqual(changes("a\nb\n", "a\nb\nc\n"), [["", "c"]]);
  assert.deepEqual(changes("", "a\nb\n"), [["", "a\nb"]]);
});

test("the edits between two texts lead from one to the other", () => {
  const words = ["a", "bb", "", "x = 1;", "}", "é 🍀"];
  // The same texts on every run.
  let seed = 7;
  const random = (limit: number) =>
    (seed = (seed * 48271) % 2147483647) % limit;
  const text = () =>
    Array.from({ length: random(9) }, () => words[random(words.length)]).join(
      "\n",
    );
  for (let i = 0; i < 3000; i++) {
    const [before, after] = [text(), text()];
    let result = "";
    let at = 0;
    let reached = 0;
    for (const { fromA, toA, fromB, toB } of compareText(before, after)) {
      const name = JSON.stringify([before, after]);
      assert.ok(fromA >= at && fromB >= reached, name);
      assert.ok(toA <= before.length && toB <= after.length, name);
      result += before.slice(at, fromA) + after.slice(fromB, toB);
      [at, reached] = [toA, toB];
    }
    assert.equal(result + before.slice(at), after);
  }
});

test("new lines are told from edited ones beside them", () => {
  const find = (before: string[], after: string[]) =>
    after.filter((_, i) => newLines(before, after)[i]);
  assert.deepEqual(find(["int a = 1;"], ["int a = 10;", "int more;"]), [
    "int more;",
  ]);
  assert.deepEqual(
    find(
      ['printf("Value = %i\\n", list[i].value);'],
      ['printf("N.%zu - ", i);', 'printf("Value = %i\\t", list[i].value);'],
    ),
    ['printf("N.%zu - ", i);'],
  );
  assert.deepEqual(find(["int b = 2;", "int c = 3;"], ["int b = 20;"]), []);
  // Nothing is left of the old lines, so they were replaced.
  assert.deepEqual(find(["puts(name);"], ["return 0;", "}"]), []);
});

test("many small edits in a long file stay apart", () => {
  const lines = Array.from({ length: 20_000 }, (_, i) => `int v${i} = ${i};`);
  const edited = lines.map((line, i) => (i % 50 ? line : line + " // edited"));
  assert.equal(changes(lines.join("\n"), edited.join("\n")).length, 400);
});

test("a notebook is compared as text without outputs", () => {
  const before = {
    ...newDoc("a.ccnb"),
    cells: [cell("markdown", "# Title"), cell("code", "int a = 1;")],
  };
  const after = {
    ...before,
    cells: [
      before.cells[0],
      { ...before.cells[1], output: { text: "1", ok: true } as never },
    ],
  };
  const same = comparedTexts(before, after);
  assert.equal(same.before, same.after);
  assert.equal(same.after, "# Title\n\n```c cell\nint a = 1;\n```\n");
  assert.equal(comparedTexts(null, after).before, null);
  // One that can't be read is compared as it is in the file.
  const damaged = { id: "x", name: "a.ccnb", source: "{" };
  assert.match(comparedTexts(damaged, after).after, /clover-c-notebook/);
  assert.equal(comparedTexts(damaged, after).before, "{");
});
