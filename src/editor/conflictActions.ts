// Shows a conflict in the editor as two colored blocks, with buttons that
// replace it with the version the user wants. Undo brings the conflict back.
import {
  EditorState,
  RangeSetBuilder,
  StateField,
  type Text,
} from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { findConflicts, type Conflict } from "../repositories/conflicts.ts";
import "./conflictActions.css";
import { msg } from "../i18n/translate.ts";

const choices = [
  { label: msg("Keep yours"), mine: true, theirs: false },
  { label: msg("Keep GitHub’s"), mine: false, theirs: true },
  { label: msg("Keep both"), mine: true, theirs: true },
];

function solve(
  view: EditorView,
  { start, middle, end }: Conflict,
  { mine, theirs }: (typeof choices)[number],
) {
  const { doc } = view.state;
  // Whole lines with their line breaks. The last line of a file has none.
  const lines = (first: number, last: number) =>
    first > last
      ? ""
      : doc.sliceString(doc.line(first).from, startOf(last + 1));
  const startOf = (line: number) =>
    line > doc.lines ? doc.length : doc.line(line).from;
  let from = startOf(start);
  const to = startOf(end + 1);
  let insert =
    (mine ? lines(start + 1, middle - 1) : "") +
    (theirs ? lines(middle + 1, end - 1) : "");
  if (end === doc.lines) {
    // Nothing follows, so the line break before the marks is one too many.
    if (insert) insert = insert.slice(0, -1);
    else from = Math.max(0, from - 1);
  }
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from },
    userEvent: "input.conflict",
  });
  view.focus();
}

class Buttons extends WidgetType {
  // Buttons of any conflict look the same. Which one they solve is read from
  // their place when they are used.
  eq() {
    return true;
  }
  toDOM(view: EditorView) {
    const bar = document.createElement("div");
    bar.className = "cm-conflict-actions";
    for (const choice of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      button.onclick = () => {
        const line = view.state.doc.lineAt(view.posAtDOM(bar)).number;
        const conflict = findConflicts(view.state.doc.toString()).find(
          ({ start }) => start === line,
        );
        if (conflict) solve(view, conflict, choice);
      };
      bar.append(button);
    }
    return bar;
  }
  ignoreEvent() {
    return true;
  }
}
const buttons = Decoration.widget({
  widget: new Buttons(),
  block: true,
  side: -1,
});
const line = (name: string) =>
  Decoration.line({ class: "cm-conflict-" + name });
const marks = {
  mark: line("mark"),
  mine: line("mine"),
  theirs: line("theirs"),
};

function decorate(doc: Text) {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { start, middle, end } of findConflicts(doc.toString()))
    for (let number = start; number <= end; number++) {
      const { from } = doc.line(number);
      if (number === start) builder.add(from, from, buttons);
      builder.add(
        from,
        from,
        number === start || number === middle || number === end
          ? marks.mark
          : number < middle
            ? marks.mine
            : marks.theirs,
      );
    }
  return builder.finish();
}

export const conflictActions = StateField.define({
  create: (state: EditorState) => decorate(state.doc),
  update: (value, { docChanged, state }) =>
    docChanged ? decorate(state.doc) : value,
  provide: (field) => EditorView.decorations.from(field),
});
