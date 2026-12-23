import assert from "node:assert/strict";
import test from "node:test";
import { cpp } from "@codemirror/lang-cpp";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { colorSpans } from "../src/editor/codeColors.ts";
import {
  lineRuns,
  mapLayout,
  restoreMinimapLook,
  scrollByDrag,
  scrollToPoint,
} from "../src/minimap.ts";

const short = {
  contentHeight: 2000,
  viewHeight: 500,
  scrollTop: 0,
  mapHeight: 500,
  scale: 0.1,
};
const long = { ...short, contentHeight: 20000 };

test("the slider covers the visible part and reaches both ends", () => {
  assert.deepEqual(mapLayout(short), {
    offset: 0,
    slider: { top: 0, height: 50 },
  });
  assert.deepEqual(mapLayout({ ...short, scrollTop: 1500 }), {
    offset: 0,
    slider: { top: 150, height: 50 },
  });
  // A map longer than the window scrolls along.
  assert.deepEqual(mapLayout({ ...long, scrollTop: 19500 }), {
    offset: 1500,
    slider: { top: 450, height: 50 },
  });
});

test("there is no slider when everything is visible", () => {
  assert.equal(mapLayout({ ...short, contentHeight: 500 }).slider, undefined);
  assert.equal(mapLayout({ ...short, contentHeight: 300 }).offset, 0);
});

test("a click centers its place and stays within the content", () => {
  assert.equal(scrollToPoint(short, 100), 750);
  assert.equal(scrollToPoint(short, 5), 0);
  assert.equal(scrollToPoint(short, 480), 1500);
  const middle = { ...long, scrollTop: 9750 };
  assert.equal(scrollToPoint(middle, 250), 9750);
});

test("dragging moves the slider with the pointer", () => {
  for (const view of [short, long]) {
    const scrollTop = scrollByDrag(view, 0, 60);
    assert.equal(Math.round(mapLayout({ ...view, scrollTop }).slider!.top), 60);
    assert.equal(
      scrollByDrag(view, 0, 9999),
      view.contentHeight - view.viewHeight,
    );
    assert.equal(scrollByDrag(view, 0, -10), 0);
  }
  assert.equal(scrollByDrag({ ...short, contentHeight: 400 }, 0, 20), 0);
});

test("a line becomes words with their column and color", () => {
  assert.deepEqual(
    lineRuns("\tint  x;", [{ from: 1, to: 4, color: "type" }], 4),
    [
      { column: 4, length: 3, color: "type" },
      { column: 9, length: 2, color: "code" },
    ],
  );
  assert.deepEqual(lineRuns("a\tb", [], 4), [
    { column: 0, length: 1, color: "code" },
    { column: 4, length: 1, color: "code" },
  ]);
  assert.deepEqual(lineRuns("  ", [], 4), []);
});

function colorsOf(doc: string, line: number) {
  const state = EditorState.create({ doc, extensions: cpp() });
  ensureSyntaxTree(state, doc.length, 5000);
  const { from, to, text } = state.doc.line(line);
  return colorSpans(state, from, to).map((span) => [
    text.slice(span.from, span.to),
    span.color,
  ]);
}

test("colors follow the code, documentation and task tags", () => {
  assert.deepEqual(colorsOf("return 42;", 1).slice(0, 2), [
    ["return", "keyword"],
    ["42", "number"],
  ]);
  assert.deepEqual(colorsOf("// a TODO here", 1), [
    ["// a ", "comment"],
    ["TODO", "task-todo"],
    [" here", "comment"],
  ]);
  // The second line of a block that starts above
  assert.deepEqual(colorsOf("/** one\n two BUG */", 2), [
    [" two ", "doc-comment"],
    ["BUG", "task-bug"],
    [" */", "doc-comment"],
  ]);
});

test("the saved look is kept, and anything unknown becomes the usual one", () => {
  const usual = { transparency: 20, size: 100 };
  assert.deepEqual(restoreMinimapLook(undefined), usual);
  assert.deepEqual(restoreMinimapLook(null), usual);
  assert.deepEqual(restoreMinimapLook({ transparency: 40, size: 150 }), {
    transparency: 40,
    size: 150,
  });
  assert.deepEqual(restoreMinimapLook({ transparency: 100, size: 60 }), usual);
  assert.deepEqual(restoreMinimapLook({ transparency: "10" }), usual);
});
