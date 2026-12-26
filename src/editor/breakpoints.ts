import {
  RangeSet,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from "@codemirror/state";
import { EditorView, gutter, GutterMarker } from "@codemirror/view";
import type { Mark } from "../workbench/useDebugger";

class Dot extends GutterMarker {
  readonly condition: string | undefined;
  constructor(condition?: string) {
    super();
    this.condition = condition;
  }
  eq(other: Dot) {
    return other.condition === this.condition;
  }
  toDOM() {
    const node = document.createElement("span");
    node.className = "cm-stop" + (this.condition ? " conditional" : "");
    if (this.condition) node.title = this.condition;
    return node;
  }
}
const room = new (class extends GutterMarker {
  toDOM() {
    const node = document.createElement("span");
    node.className = "cm-stop hidden";
    return node;
  }
})();

const show = StateEffect.define<Mark[]>();
// They move with their lines while the user types.
const field = StateField.define<RangeSet<Dot>>({
  create: () => RangeSet.empty,
  update(marks, transaction) {
    for (const effect of transaction.effects)
      if (effect.is(show))
        return RangeSet.of(
          effect.value
            .filter(({ line }) => line >= 1 && line <= transaction.newDoc.lines)
            .map(({ line, condition }) =>
              new Dot(condition).range(transaction.newDoc.line(line).from),
            ),
          true,
        );
    return transaction.docChanged ? marks.map(transaction.changes) : marks;
  },
});

function marksOf(state: EditorState) {
  const found = new Map<number, Mark>();
  for (const cursor = state.field(field).iter(); cursor.value; cursor.next()) {
    const line = state.doc.lineAt(cursor.from).number;
    const { condition } = cursor.value;
    found.set(line, { line, ...(condition ? { condition } : {}) });
  }
  return [...found.values()];
}
const same = (one: Mark[], two: Mark[]) =>
  JSON.stringify(one) === JSON.stringify(two);

/** Shows where the debugger stops, and lets the user change it. */
export function breakpointGutter(tell: {
  toggle: (line: number) => void;
  // After an edit moved them.
  move: (marks: Mark[]) => void;
  menu: (line: number, x: number, y: number) => void;
}): Extension {
  const handlers = {
    mousedown(view: EditorView, { from }: { from: number }, event: Event) {
      if ((event as MouseEvent).button !== 0) return false;
      tell.toggle(view.state.doc.lineAt(from).number);
      event.preventDefault();
      return true;
    },
    contextmenu(view: EditorView, { from }: { from: number }, event: Event) {
      const { clientX, clientY } = event as MouseEvent;
      event.preventDefault();
      tell.menu(view.state.doc.lineAt(from).number, clientX, clientY);
      return true;
    },
  };
  return [
    field,
    gutter({
      class: "cm-stops",
      markers: (view) => view.state.field(field),
      initialSpacer: () => room,
      domEventHandlers: handlers,
    }),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      const next = marksOf(update.state);
      if (!same(next, marksOf(update.startState))) tell.move(next);
    }),
  ];
}
export function showBreakpoints(view: EditorView, marks: Mark[]) {
  if (!same(marksOf(view.state), marks))
    view.dispatch({ effects: show.of(marks) });
}
