// Styles parts of C comments in the editor. The parsed code decides what a
// comment is, so markers in strings stay untouched, even when a block starts
// above the visible part.
import { syntaxTree } from "@codemirror/language";
import { type EditorState, Prec, type Range } from "@codemirror/state";
import {
  Decoration,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { findTags, type Tag, tags } from "./tasks.ts";

type Marks = (
  state: EditorState,
  comment: { from: number; to: number },
  visible: { from: number; to: number },
) => Range<Decoration>[];

function highlightComments(marks: Marks) {
  function find({ state, viewport }: EditorView) {
    const found: Range<Decoration>[] = [];
    syntaxTree(state).iterate({
      ...viewport,
      enter({ name, from, to }) {
        if (name === "LineComment" || name === "BlockComment")
          found.push(...marks(state, { from, to }, viewport));
      },
    });
    return Decoration.set(found);
  }
  return ViewPlugin.fromClass(
    class {
      decorations;
      constructor(view: EditorView) {
        this.decorations = find(view);
      }
      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        )
          this.decorations = find(update.view);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}

const docMark = Decoration.mark({ class: "cm-doc-comment" });
const docComments = highlightComments((state, { from, to }) => {
  const prefix = state.sliceDoc(from, from + 3);
  return prefix === "///" || prefix === "/**" ? [docMark.range(from, to)] : [];
});

const tagMarks = Object.fromEntries(
  tags.map((tag) => [
    tag,
    Decoration.mark({ class: "cm-task", attributes: { "data-tag": tag } }),
  ]),
) as Record<Tag, Decoration>;
const taskTags = highlightComments((state, comment, visible) => {
  // The visible part starts and ends at line breaks, so it never cuts a word.
  const from = Math.max(comment.from, visible.from);
  const text = state.sliceDoc(from, Math.min(comment.to, visible.to));
  return findTags(text).map(({ tag, index }) =>
    tagMarks[tag].range(from + index, from + index + tag.length),
  );
});

// The first one ends up innermost, so a tag keeps its color in documentation.
export const commentMarks = Prec.highest([taskTags, docComments]);
