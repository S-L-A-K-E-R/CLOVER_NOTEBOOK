import { useMemo, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { goToChange, noChanges } from "../editor/changes";
import type { Doc } from "../model";
import { comparedTexts } from "../repositories/compare";
import { ReadOnlyChanges } from "../ui/ReadOnlyChanges";
import { ChangesBar } from "./ChangesBar";
import type { ShownChanges } from "./useFileChanges";

// What changed in a notebook, as one text. Cells that were removed or moved have
// no place in the notebook itself.
export function NotebookChanges({
  file,
  shown,
  close,
}: {
  file: Doc;
  shown: ShownChanges;
  close: () => void;
}) {
  const { committed } = shown;
  const { before, after } = useMemo(
    () => comparedTexts(committed, file),
    [committed, file],
  );
  const [counts, setCounts] = useState(noChanges);
  const view = useRef<EditorView>(undefined);
  return (
    <div className="changes-view">
      <ChangesBar
        shown={shown}
        counts={counts}
        view={() => view.current}
        close={close}
      />
      <ReadOnlyChanges
        name={file.name}
        before={before}
        after={after}
        onCount={setCounts}
        onReady={(next) => {
          view.current = next;
          if (next) goToChange(next, "first");
        }}
      />
    </div>
  );
}
