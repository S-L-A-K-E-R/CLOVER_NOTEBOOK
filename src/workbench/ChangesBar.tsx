import { ArrowDown, ArrowUp, X } from "lucide-react";
import type { EditorView } from "@codemirror/view";
import { goToChange, type ChangeCounts } from "../editor/changes";
import { IconButton } from "../ui/common";
import type { ShownChanges } from "./useFileChanges";
import "./changesBar.css";
import { plural, t } from "../i18n/translate";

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
    {
      kind: "added",
      count: counts.added,
      text: plural(counts.added, "{count} line added", "{count} lines added"),
    },
    {
      kind: "edited",
      count: counts.edited,
      text: plural(
        counts.edited,
        "{count} line changed",
        "{count} lines changed",
      ),
    },
    {
      kind: "removed",
      count: counts.removed,
      text: plural(
        counts.removed,
        "{count} line removed",
        "{count} lines removed",
      ),
    },
  ].filter(({ count }) => count);
  const go = (step: 1 | -1) => {
    const editor = view();
    if (!editor) return;
    goToChange(editor, step);
    editor.focus();
  };
  return (
    <div className="changes-bar" role="group" aria-label={t("Changes")}>
      <b>
        {from
          ? t("Renamed from {from}", { from })
          : committed
            ? t("Since the last commit")
            : t("New file")}
      </b>
      <span className="changes-legend" role="status">
        {legend.map(({ kind, text }) => (
          <span key={kind} data-change={kind}>
            {text}
          </span>
        ))}
        {!legend.length &&
          (from || !committed
            ? t("The text is the same")
            : t(
                "No line is different. The line endings, the encoding or a setting may be.",
              ))}
      </span>
      {legend.length > 0 && (
        <>
          <IconButton
            label={t("Previous change")}
            textLabel={t("Previous")}
            onClick={() => go(-1)}
          >
            <ArrowUp />
          </IconButton>
          <IconButton
            label={t("Next change")}
            textLabel={t("Next")}
            onClick={() => go(1)}
          >
            <ArrowDown />
          </IconButton>
        </>
      )}
      <IconButton
        label={t("Hide changes")}
        textLabel={t("Hide")}
        onClick={close}
      >
        <X />
      </IconButton>
    </div>
  );
}
