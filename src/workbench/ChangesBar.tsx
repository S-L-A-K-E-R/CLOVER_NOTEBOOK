import { ArrowDown, ArrowUp, X } from "lucide-react";
import type { EditorView } from "@codemirror/view";
import { goToChange, type ChangeCounts } from "../editor/changes";
import { IconButton } from "../ui/common";
import type { ShownChanges } from "./useFileChanges";
import "./changesBar.css";

const lines = (count: number) => (count === 1 ? "1 line" : `${count} lines`);

// Above a file that shows what changed: what the colors mean, how much there is,
// and buttons to go through it.
export function ChangesBar({
  shown: { from, committed },
  counts,
  view,
  close,
}: {
  shown: Pick<ShownChanges, "from" | "committed">;
  counts: ChangeCounts;
  view: () => EditorView | undefined;
  close: () => void;
}) {
  const legend = [
    { kind: "added", label: "added", count: counts.added },
    { kind: "edited", label: "changed", count: counts.edited },
    { kind: "removed", label: "removed", count: counts.removed },
  ].filter(({ count }) => count);
  const go = (step: 1 | -1) => {
    const editor = view();
    if (!editor) return;
    goToChange(editor, step);
    editor.focus();
  };
  return (
    <div className="changes-bar" role="group" aria-label="Changes">
      <b>
        {from
          ? `Renamed from ${from}`
          : committed
            ? "Since the last commit"
            : "New file"}
      </b>
      <span className="changes-legend" role="status">
        {legend.map(({ kind, label, count }) => (
          <span key={kind} data-change={kind}>
            {lines(count)} {label}
          </span>
        ))}
        {!legend.length &&
          (from || !committed
            ? "The text is the same"
            : "No line is different. The line endings, the encoding or a setting may be.")}
      </span>
      {legend.length > 0 && (
        <>
          <IconButton
            label="Previous change"
            textLabel="Previous"
            onClick={() => go(-1)}
          >
            <ArrowUp />
          </IconButton>
          <IconButton
            label="Next change"
            textLabel="Next"
            onClick={() => go(1)}
          >
            <ArrowDown />
          </IconButton>
        </>
      )}
      <IconButton label="Hide changes" textLabel="Hide" onClick={close}>
        <X />
      </IconButton>
    </div>
  );
}
