import type { Paste } from "../runtime/paste";
import "./paste.css";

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
      aria-label="Review terminal paste"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }
      }}
    >
      <strong>
        Review paste ·{" "}
        {paste.finalNewline ? "Final newline included" : "No final newline"}
      </strong>
      <ol>
        {paste.lines.slice(0, 50).map((text, i) => (
          <li key={i}>
            <code>{text || <em>Blank line</em>}</code>
            <span aria-label="Newline"> ↵</span>
          </li>
        ))}
        {count > 50 && <li>{count - 50} more complete lines</li>}
      </ol>
      {paste.draft && (
        <div>
          Keep editable · <code>{paste.draft}</code>
        </div>
      )}
      <div className="paste-actions">
        <button onClick={cancel} autoFocus>
          Cancel
        </button>
        <button className="primary" onClick={send}>
          Send {count} {count === 1 ? "line" : "lines"}
        </button>
      </div>
    </section>
  );
}
