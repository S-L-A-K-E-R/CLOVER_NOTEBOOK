import assert from "node:assert/strict";
import test from "node:test";
import { cpp } from "@codemirror/lang-cpp";
import { indentUnit } from "@codemirror/language";
import {
  EditorSelection,
  EditorState,
  type Extension,
} from "@codemirror/state";
import { pressTab } from "../src/editor/tabKey.ts";

// Presses Tab in a text where "|" marks each caret, or "[" and "]" a
// selection, and returns the text marked in the same way.
function tab(marked: string, extra: Extension = [], unit = "    ") {
  let text = "";
  const ranges = [];
  let anchor = 0;
  for (const character of marked) {
    if (character === "|") ranges.push(EditorSelection.cursor(text.length));
    else if (character === "[") anchor = text.length;
    else if (character === "]")
      ranges.push(EditorSelection.range(anchor, text.length));
    else text += character;
  }
  let state = EditorState.create({
    doc: text,
    selection: EditorSelection.create(ranges),
    extensions: [
      EditorState.allowMultipleSelections.of(true),
      EditorState.tabSize.of(4),
      indentUnit.of(unit),
      extra,
    ],
  });
  pressTab({
    state,
    dispatch: (transaction) => (state = transaction.state),
  });
  let result = state.doc.toString();
  for (const { from, to, empty } of [...state.selection.ranges].reverse())
    result = empty
      ? `${result.slice(0, from)}|${result.slice(from)}`
      : `${result.slice(0, from)}[${result.slice(from, to)}]${result.slice(to)}`;
  return result;
}

test("Tab inside a line pushes only what follows the caret", () => {
  assert.equal(tab("int a |= 1;"), "int a   |= 1;");
  assert.equal(tab("abcd|e"), "abcd    |e");
  assert.equal(tab("x;|"), "x;  |");
  assert.equal(tab("\ta|b"), "\ta   |b");
});

test("Tab before the code of a line pushes all of it", () => {
  assert.equal(tab("|int a;"), "    |int a;");
  assert.equal(tab("    |int a;"), "        |int a;");
  assert.equal(tab("   |int a;"), "    |int a;");
});

test("Tab with anything selected indents the whole line", () => {
  assert.equal(tab("int [a] = 1;"), "    int [a] = 1;");
  assert.equal(tab("int [abc = 1];"), "    int [abc = 1];");
});

test("Tab with several lines selected indents those with code", () => {
  assert.equal(tab("a[b\n\nc]d\ne"), "    a[b\n\n    c]d\ne");
  assert.equal(tab("[a\n]b"), "    [a\n]b");
});

test("Tab moves each of several carets to its own tab stop", () => {
  assert.equal(tab("a |= 1;\nabcd |= 2;"), "a   |= 1;\nabcd    |= 2;");
  assert.equal(tab("a|b|c"), "a   |b   |c");
});

test("Tab on a blank line goes to where its code belongs", () => {
  const before = "int main(void) {\n    if (1) {\n";
  const after = "\n    }\n}\n";
  assert.equal(tab(`${before}|${after}`, cpp()), `${before}        |${after}`);
  assert.equal(
    tab(`${before}        |${after}`, cpp()),
    `${before}            |${after}`,
  );
  assert.equal(tab("int a;\n|", cpp()), "int a;\n    |");
});

test("Tab writes real tabs where they are the indentation", () => {
  assert.equal(tab("A|= 1", [], "\t"), "A\t|= 1");
  assert.equal(tab("a[b]", [], "\t"), "\ta[b]");
});

test("Tab leaves read-only code alone", () => {
  assert.equal(tab("a|b", EditorState.readOnly.of(true)), "a|b");
});
