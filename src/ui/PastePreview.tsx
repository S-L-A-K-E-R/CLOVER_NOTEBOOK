import type { Paste } from "../runtime/paste";
import "./paste.css";
import { rich } from "../i18n/rich";
import { plural, t } from "../i18n/translate";

export function PastePreview({
  paste,
  send,
  cancel,
}: {
  paste: Paste;
  send: () => void;
  cancel: () => void;
}) {
  const count = paste.lines.length;
  return (
    <section
      className="paste-preview"
      aria-label={t("Review terminal paste")}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }
      }}
    >
      <strong>
        {t("Review paste")} ·{" "}
        {paste.finalNewline
          ? t("Final newline included")
          : t("No final newline")}
      </strong>
      <ol>
        {paste.lines.slice(0, 50).map((text, i) => (
          <li key={i}>
            <code>{text || <em>{t("Blank line")}</em>}</code>
            <span aria-label={t("Newline")}> ↵</span>
          </li>
        ))}
        {count > 50 && (
          <li>
            {plural(
              count - 50,
              "{count} more complete line",
              "{count} more complete lines",
            )}
          </li>
        )}
      </ol>
      {paste.draft && (
        <div>
          {rich("Keep editable · <code>{draft}</code>", { draft: paste.draft })}
        </div>
      )}
      <div className="paste-actions">
        <button onClick={cancel} autoFocus>
          {t("Cancel")}
        </button>
        <button className="primary" onClick={send}>
          {plural(count, "Send {count} line", "Send {count} lines")}
        </button>
      </div>
    </section>
  );
}
