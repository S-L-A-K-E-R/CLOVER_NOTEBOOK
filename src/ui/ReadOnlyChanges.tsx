import { cpp, cppLanguage } from "@codemirror/lang-cpp";
import { markdown } from "@codemirror/lang-markdown";
import { syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView, lineNumbers } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { buildFileExtension } from "../editor/buildFiles";
import {
  countChanges,
  showChanges,
  type ChangeCounts,
} from "../editor/changes";
import { isCodeFile, isNotebook } from "../language";
import { codeHighlight } from "../editor/codeColors";

const languageOf = (name: string) =>
  isNotebook(name) || name.endsWith(".md")
    ? markdown({
        codeLanguages: (info) => (/^c\b/.test(info) ? cppLanguage : null),
      })
    : isCodeFile(name)
      ? cpp()
      : buildFileExtension(name);

// What changed between two texts, or one text without a `before`, to read only.
export function ReadOnlyChanges({
  name,
  before,
  after,
  onCount,
  onReady,
}: {
  // Decides the colors.
  name: string;
  before?: string | null;
  after: string;
  onCount?: (counts: ChangeCounts) => void;
  onReady?: (view: EditorView | undefined) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const asNotebook = isNotebook(name);
    const view = new EditorView({
      parent: root.current!,
      state: EditorState.create({
        doc: after,
        extensions: [
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          EditorView.lineWrapping,
          // Still reached with the keyboard, to scroll.
          EditorView.contentAttributes.of({
            "aria-label": name,
            tabindex: "0",
          }),
          // The lines of a notebook written as one text have no number.
          asNotebook ? [] : lineNumbers(),
          languageOf(name),
          syntaxHighlighting(codeHighlight),
          before === undefined
            ? []
            : showChanges(before, () => {}, {
                collapse: true,
                // Without its cell, a removed line would get wrong colors.
                colorRemoved: !asNotebook,
              }),
        ],
      }),
    });
    onCount?.(countChanges(view.state));
    onReady?.(view);
    return () => {
      onReady?.(undefined);
      view.destroy();
    };
  }, [name, before, after]);
  return <div ref={root} className="editor full" />;
}
