import { Fragment } from "react";
import type { PathUpdate } from "../references/update";
import { plural, t } from "../i18n/translate";
import "./pathUpdates.css";

// More rows than this only slow the window down. Nobody reads them all.
const mostRows = 200;

// The places that name a renamed or moved file, each as it will be. The user
// can leave some of them as they are.
export function PathUpdates({
  updates,
  skipped,
  skip,
}: {
  updates: PathUpdate[];
  skipped: ReadonlySet<string>;
  skip: (keys: ReadonlySet<string>) => void;
}) {
  if (!updates.length) return null;
  const ready = updates.filter(({ text }) => text !== undefined);
  const unclear = byLine(updates.filter(({ text }) => text === undefined));
  const lines = byLine(ready);
  const chosen = ready.filter(({ key }) => !skipped.has(key)).length;
  function choose(keys: string[], on: boolean) {
    const next = new Set(skipped);
    for (const key of keys) {
      if (on) next.delete(key);
      else next.add(key);
    }
    skip(next);
  }
  return (
    <fieldset className="path-updates">
      <legend>{t("Files that use it")}</legend>
      {ready.length > 0 && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={chosen > 0}
              ref={(box) => {
                if (box)
                  box.indeterminate = chosen > 0 && chosen < ready.length;
              }}
              onChange={() =>
                choose(
                  ready.map(({ key }) => key),
                  chosen < ready.length,
                )
              }
            />
            {plural(
              ready.length,
              "Update {count} path",
              "Update {count} paths",
            )}
          </label>
          <ul>
            {lines.slice(0, mostRows).map((line) => {
              const keys = line.map(({ key }) => key);
              return (
                <li key={keys[0]}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!keys.some((key) => skipped.has(key))}
                      onChange={(e) => choose(keys, e.target.checked)}
                    />
                    <Line updates={line} />
                  </label>
                </li>
              );
            })}
          </ul>
          {lines.length > mostRows && (
            <p className="muted">
              {t("And {number} more", { number: lines.length - mostRows })}
            </p>
          )}
        </>
      )}
      {unclear.length > 0 && (
        <>
          <p className="muted">
            {t("Check these yourself, because they could mean another file:")}
          </p>
          <ul>
            {unclear.slice(0, mostRows).map((line) => (
              <li key={line[0].key}>
                <Line updates={line} />
              </li>
            ))}
          </ul>
        </>
      )}
    </fieldset>
  );
}

const lineStart = ({ source, from }: PathUpdate) =>
  source.lastIndexOf("\n", from - 1) + 1;

// A line of a Makefile can name several files, and is read as a whole.
function byLine(updates: PathUpdate[]) {
  const lines = new Map<string, PathUpdate[]>();
  for (const update of updates) {
    const key = update.part + ":" + lineStart(update);
    const line = lines.get(key);
    if (line) line.push(update);
    else lines.set(key, [update]);
  }
  return [...lines.values()];
}

function Line({ updates }: { updates: PathUpdate[] }) {
  const { doc, part, source } = updates[0];
  const start = lineStart(updates[0]);
  const end = (source + "\n").indexOf("\n", start);
  const cell = doc.cells?.findIndex(({ id }) => id === part);
  return (
    <span className="place">
      <small>
        {doc.name} ·{" "}
        {cell === undefined
          ? ""
          : t("Cell {number}", { number: cell + 1 }) + " · "}
        L{source.slice(0, start).split("\n").length}
      </small>
      <code>
        {updates.map(({ key, from, to, text }, i) => (
          <Fragment key={key}>
            {i
              ? source.slice(updates[i - 1].to, from)
              : source.slice(start, from).trimStart()}
            <b>{text ?? source.slice(from, to)}</b>
          </Fragment>
        ))}
        {source.slice(updates.at(-1)!.to, end)}
      </code>
    </span>
  );
}
