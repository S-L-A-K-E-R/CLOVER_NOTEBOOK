// Marks in the editor what changed since an earlier version: new lines are
// green, edited ones are yellow, and the lines that were there before are shown
// in red above them. The marks follow while the user types.
import {
  getChunks,
  getOriginalDoc,
  unifiedMergeView,
  type Chunk,
} from "@codemirror/merge";
import {
  EditorSelection,
  RangeSetBuilder,
  type EditorState,
  type Extension,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import { compareText } from "./compareText.ts";
import { newLines } from "./newLines.ts";
import "./changes.css";

// In lines.
export type ChangeCounts = { added: number; edited: number; removed: number };
export const noChanges: ChangeCounts = { added: 0, edited: 0, removed: 0 };

const chunksOf = (state: EditorState) => getChunks(state)?.chunks ?? [];
// An empty text has one empty line, which nobody would call edited or removed.
const isNew = (state: EditorState, chunk: Chunk) =>
  chunk.fromA === chunk.toA || !getOriginalDoc(state).length;
const isGone = (state: EditorState, chunk: Chunk) =>
  chunk.fromB === chunk.toB || !state.doc.length;

// Whether each current line of a change is new. A new line beside an edited one
// belongs to the same change. The library keeps `changes` while a chunk only
// moves, so typing elsewhere does not repeat this.
const known = new WeakMap<Chunk["changes"], boolean[]>();
function newLinesOf(state: EditorState, chunk: Chunk) {
  let result = known.get(chunk.changes);
  if (!result) {
    const text = state.sliceDoc(chunk.fromB, chunk.endB).split("\n");
    result = isNew(state, chunk)
      ? text.map(() => true)
      : newLines(
          getOriginalDoc(state)
            .sliceString(chunk.fromA, chunk.endA)
            .split("\n"),
          text,
        );
    known.set(chunk.changes, result);
  }
  return result;
}

const addedLine = Decoration.line({ class: "cm-line-added" });
const editedLine = Decoration.line({ class: "cm-line-edited" });

// The library marks both kinds of line alike. Only draws what is on screen.
const lineMarks = ViewPlugin.fromClass(
  class {
    marks: DecorationSet;
    constructor(view: EditorView) {
      this.marks = markLines(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        chunksOf(update.startState) !== chunksOf(update.state)
      )
        this.marks = markLines(update.view);
    }
  },
  { decorations: (plugin) => plugin.marks },
);
function markLines({ state, viewport }: EditorView) {
  const builder = new RangeSetBuilder<Decoration>();
  for (const chunk of chunksOf(state)) {
    if (chunk.fromB > viewport.to) break;
    if (isGone(state, chunk) || chunk.toB < viewport.from) continue;
    const first = state.doc.lineAt(chunk.fromB).number;
    const areNew = newLinesOf(state, chunk);
    let line = state.doc.lineAt(Math.max(chunk.fromB, viewport.from));
    const end = Math.min(chunk.endB, viewport.to);
    for (;;) {
      const mark = areNew[line.number - first] ? addedLine : editedLine;
      builder.add(line.from, line.from, mark);
      if (line.to >= end) break;
      line = state.doc.line(line.number + 1);
    }
  }
  return builder.finish();
}

export function countChanges(state: EditorState): ChangeCounts {
  const counts = { ...noChanges };
  for (const chunk of chunksOf(state)) {
    const areNew = isGone(state, chunk) ? [] : newLinesOf(state, chunk);
    const added = areNew.filter(Boolean).length;
    const edited = areNew.length - added;
    counts.added += added;
    counts.edited += edited;
    if (isNew(state, chunk)) continue;
    const before =
      getOriginalDoc(state).lineAt(chunk.endA).number -
      getOriginalDoc(state).lineAt(chunk.fromA).number +
      1;
    counts.removed += Math.max(0, before - edited);
  }
  return counts;
}

// `before` is null for a file that is new as a whole.
export function showChanges(
  before: string | null,
  onCount: (counts: ChangeCounts) => void,
  { collapse = false, colorRemoved = true } = {},
): Extension {
  const original = before ?? "";
  return [
    unifiedMergeView({
      original,
      gutter: false,
      mergeControls: false,
      syntaxHighlightDeletions: colorRemoved,
      diffConfig: { override: compareText },
      collapseUnchanged: collapse ? { margin: 3, minSize: 6 } : undefined,
    }),
    lineMarks,
    original ? [] : EditorView.editorAttributes.of({ class: "cm-all-new" }),
    EditorView.updateListener.of(({ startState, state }) => {
      if (getChunks(startState)?.chunks !== getChunks(state)?.chunks)
        onCount(countChanges(state));
    }),
  ];
}

// Moves the caret to the next or previous change, and starts over at the end.
export function goToChange(view: EditorView, step: 1 | -1 | "first") {
  const chunks = chunksOf(view.state);
  if (!chunks.length) return;
  const { head } = view.state.selection.main;
  const chunk =
    step === "first"
      ? chunks[0]
      : step === 1
        ? (chunks.find(({ fromB }) => fromB > head) ?? chunks[0])
        : (chunks.findLast(({ endB }) => endB < head) ?? chunks.at(-1)!);
  const at = Math.min(chunk.fromB, view.state.doc.length);
  view.dispatch({
    selection: EditorSelection.cursor(at),
    effects: EditorView.scrollIntoView(at, { y: "center" }),
  });
}
