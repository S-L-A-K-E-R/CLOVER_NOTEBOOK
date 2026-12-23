// Editing for files where a tab and spaces mean different things, such as a
// Makefile. The Tab key inserts a real tab, whatever the indent setting says.
import { indentUnit } from "@codemirror/language";
import {
  EditorSelection,
  type Extension,
  type StateCommand,
} from "@codemirror/state";
import { keymap } from "@codemirror/view";

// The usual Enter command measures the indentation and writes it again in the
// current unit. That would turn spaces into tabs, so copy it as it is.
export const newlineKeepingIndent: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false;
  const changes = state.changeByRange(({ from, to }) => {
    const line = state.doc.lineAt(from);
    const indent = /^[\t ]*/.exec(line.text)![0];
    // With the caret inside the indentation, only what is before it is copied,
    // because the rest already moves to the new line.
    const insert = state.lineBreak + indent.slice(0, from - line.from);
    return {
      changes: { from, to, insert },
      range: EditorSelection.cursor(from + insert.length),
    };
  });
  dispatch(state.update(changes, { scrollIntoView: true, userEvent: "input" }));
  return true;
};

export const realTabs: Extension = [
  indentUnit.of("\t"),
  keymap.of([{ key: "Enter", run: newlineKeepingIndent }]),
];
