import { useEffect, useRef, useState } from "react";
import type { Location } from "./Sidebar";
import type { RenamePlan, Target } from "../editor/symbols";
import type { Doc } from "../model";
import { Modal } from "./common";
import { rich } from "../i18n/rich";
import { plural, t } from "../i18n/translate";

export function RenameSymbol({
  plan,
  commit,
  close,
}: {
  plan: RenamePlan;
  commit: (changed: Doc[], name: string) => void;
  close: () => void;
}) {
  const { files, target } = plan;
  const [next, change] = useState(target.name);
  const [error, fail] = useState("");
  // In C++, Clang reads the renamed programs first.
  const [checking, check] = useState(false);
  // The workspace can change meanwhile, and commit has to notice.
  const latest = useRef(commit);
  latest.current = commit;
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);
  const count = target.occurrences.length;
  return (
    <Modal title={t("Rename symbol")} close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (checking) return;
          check(true);
          try {
            const changed = await plan.apply(next);
            if (!closed.current) latest.current(changed, next);
          } catch (e) {
            fail((e as Error).message);
          } finally {
            check(false);
          }
        }}
      >
        <label>
          {rich("New name for <code>{name}</code>", { name: target.name })}
          <input
            data-focus
            value={next}
            readOnly={checking}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              change(e.target.value);
              fail("");
            }}
          />
        </label>
        <p>
          {plural(
            count,
            "{count} occurrence in {files}",
            "{count} occurrences in {files}",
            { files: filesOf(files, target) },
          )}{" "}
          · {t("History keeps the version before")}
        </p>
        <SymbolSites files={files} target={target} next={next} />
        {sites(files, target).some((site) => site.doc.cells) && (
          <p className="muted">
            {t(
              "Uses document order. Run All to refresh the session after renaming.",
            )}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button
            className="primary"
            disabled={checking || !next || next === target.name}
          >
            {checking ? t("Checking…") : t("Rename")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

type Part = { doc: Doc; cell?: number; source: string };
function sites(files: Doc[], target: Target) {
  const parts = new Map<string, Part>();
  for (const doc of files) {
    if (!doc.cells) parts.set(doc.id, { doc, source: doc.source });
    doc.cells?.forEach(({ id, source }, cell) =>
      parts.set(id, { doc, cell, source }),
    );
  }
  return target.occurrences.map((o) => ({ ...o, ...parts.get(o.id)! }));
}

// One file by name, several as a count.
export function filesOf(files: Doc[], target: Target) {
  const names = new Set(sites(files, target).map((site) => site.doc.name));
  return names.size === 1
    ? [...names][0]
    : plural(names.size, "{count} file", "{count} files");
}

export function SymbolSites({
  files,
  target,
  next = target.name,
  jumpTo,
}: {
  files: Doc[];
  target: Target;
  next?: string;
  jumpTo?: (location: Location) => void;
}) {
  const all = sites(files, target);
  const several = new Set(all.map((site) => site.doc)).size > 1;
  const [page, setPage] = useState(0);
  const count = target.occurrences.length;
  const start = page * 40;
  return (
    <>
      <ol className="rename-sites" key={page}>
        {all
          .slice(start, start + 40)
          .map(({ id, from, to, doc, cell, source }) => {
            const line = source.slice(0, from).split("\n");
            const before = line.at(-1)!;
            const content = (
              <>
                <span>
                  {several ? doc.name + " · " : ""}
                  {cell === undefined
                    ? ""
                    : t("Cell {number}", { number: cell + 1 }) + " · "}
                  L{line.length}
                </span>{" "}
                <code>
                  {before}
                  <b>{next}</b>
                  {source.slice(to).split("\n", 1)[0]}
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
            {t("Previous")}
          </button>
          {t("{first}–{last} of {count}", {
            first: start + 1,
            last: Math.min(count, start + 40),
            count,
          })}
          <button
            type="button"
            disabled={start + 40 >= count}
            onClick={() => setPage(page + 1)}
          >
            {t("Next")}
          </button>
        </div>
      )}
    </>
  );
}
