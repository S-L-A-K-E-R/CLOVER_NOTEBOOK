import { useState } from "react";
import type { Location } from "./Sidebar";
import type { Binding, prepareRename } from "../editor/symbols";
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
        <SymbolSites doc={doc} target={target} next={next} />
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

export function SymbolSites({
  doc,
  target,
  next = target.name,
  jumpTo,
}: {
  doc: Doc;
  target: Binding;
  next?: string;
  jumpTo?: (location: Location) => void;
}) {
  const files = doc.cells ?? [doc];
  const [page, setPage] = useState(0);
  const count = target.occurrences.length;
  const start = page * 40;
  return (
    <>
      <ol className="rename-sites" key={page}>
        {target.occurrences.slice(start, start + 40).map(({ id, from, to }) => {
          const i = files.findIndex((f) => f.id === id);
          const src = files[i].source;
          const line = src.slice(0, from).split("\n");
          const before = line.at(-1)!;
          const content = (
            <>
              <span>
                {doc.cells ? "Cell " + (i + 1) + " · " : ""}L{line.length}
              </span>{" "}
              <code>
                {before}
                <b>{next}</b>
                {src.slice(to).split("\n", 1)[0]}
              </code>
            </>
          );
          return (
            <li key={id + ":" + from}>
              {jumpTo ? (
                <button
                  type="button"
                  onClick={() =>
                    jumpTo({
                      doc,
                      cell: doc.cells ? id : undefined,
                      line: line.length,
                      col: before.length + 1,
                      len: to - from,
                    })
                  }
                >
                  {content}
                </button>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ol>
      {count > 40 && (
        <div className="actions">
          <button
            type="button"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          {start + 1}–{Math.min(count, start + 40)} of {count}
          <button
            type="button"
            disabled={start + 40 >= count}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
