// The theme color of each part of the code, for the editor and the minimap.
import { HighlightStyle, syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import type { Span } from "../minimap.ts";
import { findTags } from "./tasks.ts";

const colors = [
  {
    tag: [t.keyword, t.controlKeyword, t.modifier, t.definitionKeyword],
    name: "keyword",
  },
  { tag: [t.typeName, t.standard(t.typeName), t.className], name: "type" },
  { tag: [t.comment], name: "comment", style: { fontStyle: "italic" } },
  {
    tag: [t.string, t.special(t.string), t.character, t.regexp],
    name: "string",
  },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName)],
    name: "fn",
  },
  {
    tag: [t.number, t.bool, t.null, t.constant(t.name), t.literal],
    name: "number",
  },
  { tag: [t.meta, t.processingInstruction, t.macroName], name: "meta" },
  { tag: [t.operator, t.punctuation, t.bracket], name: "punct" },
  { tag: [t.escape], name: "number" },
  { tag: [t.heading, t.strong], name: "accent", style: { fontWeight: "bold" } },
];

export const codeHighlight = HighlightStyle.define(
  colors.map(({ tag, name, style }) => ({
    tag,
    color: `var(--${name})`,
    ...style,
  })),
);

const colorNames = tagHighlighter(
  colors.map(({ tag, name }) => ({ tag, class: name })),
);

// The colors of a part of one line, with positions counted from its start.
// Uses what the editor has read so far, so it never waits for a long file.
export function colorSpans(state: EditorState, from: number, to: number) {
  const tree = syntaxTree(state);
  const spans: Span[] = [];
  highlightTree(
    tree,
    colorNames,
    (start, end, names) => {
      let color = names.split(" ").at(-1)!;
      let at = start - from;
      const add = (end: number, color: string) => {
        if (end > at) spans.push({ from: at, to: end, color });
        at = end;
      };
      if (color === "comment") {
        // The same colors as in commentMarks.ts
        const comment = tree.resolveInner(start, 1);
        if (comment.name === "LineComment" || comment.name === "BlockComment") {
          const opening = state.sliceDoc(comment.from, comment.from + 3);
          if (opening === "///" || opening === "/**") color = "doc-comment";
          for (const { tag, index } of findTags(state.sliceDoc(start, end))) {
            add(start - from + index, color);
            add(at + tag.length, "task-" + tag.toLowerCase());
          }
        }
      }
      add(end - from, color);
    },
    from,
    to,
  );
  return spans;
}
