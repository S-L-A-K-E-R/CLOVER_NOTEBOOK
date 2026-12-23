// The Tab key, close to CLion and VS Code. A caret pushes only what follows it,
// to the next tab stop. A selection, however short, indents its whole lines.
import { indentLess } from "@codemirror/commands";
import {
  getIndentation,
  getIndentUnit,
  indentString,
  indentUnit,
} from "@codemirror/language";
import {
  countColumn,
  EditorSelection,
  type EditorState,
  type Line,
  type StateCommand,
} from "@codemirror/state";
import type { KeyBinding } from "@codemirror/view";

const isBlank = (line: Line) => !line.text.trim();

function indentSelectedLines(state: EditorState) {
  const starts = new Set<number>();
  for (const { from, to, empty } of state.selection.ranges) {
    const first = state.doc.lineAt(from).number;
    const last = state.doc.lineAt(to).number;
    for (let number = first; number <= last; number++) {
      const line = state.doc.line(number);
      // A selection that ends at the start of a line does not include it.
      if (!empty && number > first && to === line.from) continue;
      // Blank lines inside a selection would only get trailing spaces.
      if (first !== last && isBlank(line)) continue;
      starts.add(line.from);
    }
  }
  const insert = state.facet(indentUnit);
  const changes = state.changes([...starts].map((from) => ({ from, insert })));
  return { changes, selection: state.selection.map(changes, 1) };
}

// On a blank line, the first Tab goes straight to where its code belongs.
function indentBlankLine(state: EditorState, line: Line) {
  const wanted = getIndentation(state, line.from);
  if (!wanted || wanted <= countColumn(line.text, state.tabSize)) return null;
  return indentString(state, wanted);
}

function pushAfterCarets(state: EditorState) {
  const usesTabs = state.facet(indentUnit).includes("\t");
  const unit = getIndentUnit(state);
  // Several carets can be on one line, where each moves the next ones.
  let previousLine = 0;
  let added = 0;
  const isAlone = state.selection.ranges.length === 1;
  return state.changeByRange(({ head }) => {
    const line = state.doc.lineAt(head);
    if (line.number !== previousLine) added = 0;
    previousLine = line.number;

    const indent =
      isAlone && isBlank(line) ? indentBlankLine(state, line) : null;
    if (indent !== null) {
      return {
        changes: { from: line.from, to: line.to, insert: indent },
        range: EditorSelection.cursor(line.from + indent.length),
      };
    }

    const before = line.text.slice(0, head - line.from);
    const column = countColumn(before, state.tabSize) + added;
    const insert = usesTabs ? "\t" : " ".repeat(unit - (column % unit));
    added += insert.length;
    return {
      changes: { from: head, insert },
      range: EditorSelection.cursor(head + insert.length),
    };
  });
}

export const pressTab: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) return false;
  const hasSelection = state.selection.ranges.some((range) => !range.empty);
  const edit = hasSelection
    ? indentSelectedLines(state)
    : pushAfterCarets(state);
  dispatch(
    state.update(edit, { scrollIntoView: true, userEvent: "input.indent" }),
  );
  return true;
};

export const tabKey: KeyBinding = {
  key: "Tab",
  run: pressTab,
  shift: indentLess,
};
