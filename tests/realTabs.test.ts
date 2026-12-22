import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";
import { newlineKeepingIndent } from "../src/editor/realTabs.ts";

// Presses Enter at the "|" and returns the text with the caret marked again.
function enter(text: string) {
  let state = EditorState.create({
    doc: text.replace("|", ""),
    selection: { anchor: text.indexOf("|") },
  });
  newlineKeepingIndent({
    state,
    dispatch: (transaction) => (state = transaction.state),
  });
  const caret = state.selection.main.head;
  return state.sliceDoc(0, caret) + "|" + state.sliceDoc(caret);
}

test("Enter copies tabs and spaces exactly", () => {
  assert.equal(enter("a:\n\techo|"), "a:\n\techo\n\t|");
  assert.equal(enter("S = a \\\n        b|"), "S = a \\\n        b\n        |");
  assert.equal(enter("\t  a|b"), "\t  a\n\t  |b");
  assert.equal(enter("a:|"), "a:\n|");
});

test("Enter inside the indentation does not indent the line twice", () => {
  assert.equal(enter("|\techo"), "\n|\techo");
  assert.equal(enter("\t|\techo"), "\t\n\t|\techo");
});
