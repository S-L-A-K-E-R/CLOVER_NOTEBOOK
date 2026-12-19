import { useState } from "react";
import type { prepareRename } from "../editor/symbols";
import type { Doc } from "../model";
import { Modal } from "./common";

export function RenameSymbol({
  plan,
  commit,
  close,
}: {
  plan: ReturnType<typeof prepareRename>;
  commit: (doc: Doc) => void;
  close: () => void;
}) {
  const { doc, target } = plan;
  const [next, change] = useState(target.name);
  const [error, fail] = useState("");
  const files = doc.cells ?? [doc];
  const count = target.occurrences.length;
  return (
    <Modal title="Rename symbol" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            commit(plan.apply(next));
          } catch (e) {
            fail((e as Error).message);
          }
        }}
      >
        <label>
          New name for <code>{target.name}</code>
          <input
            data-focus
            value={next}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              change(e.target.value);
              fail("");
            }}
          />
        </label>
        <p>
          {count} {count === 1 ? "occurrence" : "occurrences"} in {doc.name} ·
          Snapshot saved on rename
        </p>
        <ol className="rename-sites">
          {target.occurrences.slice(0, 40).map(({ id, from, to }) => {
            const i = files.findIndex((f) => f.id === id);
            const src = files[i].source;
            const line = src.slice(0, from).split("\n");
            return (
              <li key={id + ":" + from}>
                <span>
                  {doc.cells ? "Cell " + (i + 1) + " · " : ""}L{line.length}
                </span>{" "}
                <code>
                  {line.at(-1)}
                  <b>{next}</b>
                  {src.slice(to).split("\n", 1)[0]}
                </code>
              </li>
            );
          })}
        </ol>
        {count > 40 && <p>Showing the first 40 matches.</p>}
        {doc.cells && (
          <p className="muted">
            Uses document order. Run All to refresh the session after renaming.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={!next || next === target.name}>
            Rename
          </button>
        </div>
      </form>
    </Modal>
  );
}
