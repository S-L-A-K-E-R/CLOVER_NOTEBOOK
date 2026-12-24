import { useState } from "react";
import type { Doc } from "../model";
import type { Runner } from "../runtime/useRunner";
import type { LinkReport } from "../editor/linker";
import "./linker.css";
import { rich } from "../i18n/rich";
import { t } from "../i18n/translate";

export function LinkerHelp({
  runner: r,
  report,
  open,
}: {
  runner: Runner;
  report: LinkReport;
  open: (file: Doc) => void;
}) {
  const { entries, built, suggested } = report;
  const initial =
    built.find((f) => entries.includes(f.id))?.id ?? entries[0] ?? built[0].id;
  const [entry, choose] = useState(initial);
  const [selected, set] = useState(
    () =>
      new Set(
        [...built.map((f) => f.id), ...suggested].filter(
          (id) => !entries.includes(id),
        ),
      ),
  );
  const target = r.sources.find((f) => f.id === entry);
  return (
    <section className="linker" aria-label={t("Linker help")}>
      <p>
        {rich("Sources in this build · {value}", {
          value: built.map((f) => f.name).join(", "),
        })}
      </p>
      {report.automatic ? (
        <p>
          {t(
            "Clover added the files that define what this program uses. To decide yourself, choose them here.",
          )}
        </p>
      ) : (
        <details>
          <summary>{t("Original linker output")}</summary>
          <pre>{report.raw}</pre>
        </details>
      )}
      <fieldset disabled={r.busy}>
        <legend>{t("Choose files to build")}</legend>
        <label>
          {rich("Entry point<select>{value}</select>", {
            value: r.sources.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {entries.includes(f.id) ? " · main" : ""}
              </option>
            )),
            select: (text) => (
              <select
                aria-label="Entry point"
                value={entry}
                onChange={(e) => choose(e.target.value)}
              >
                {text}
              </select>
            ),
          })}
        </label>
        {r.sources
          .filter((f) => f.id !== entry)
          .map((f) => (
            <label key={f.id}>
              <input
                type="checkbox"
                checked={selected.has(f.id)}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(f.id);
                  else next.delete(f.id);
                  set(next);
                }}
              />
              {f.name}
              {entries.includes(f.id) ? t(" · also defines main") : ""}
            </label>
          ))}
        <p>
          {t(
            "Applies to this entry point until reset or reload. Other files stay in the workspace.",
          )}
        </p>
        <button
          className="primary"
          disabled={!target}
          onClick={() => {
            if (!target) return;
            r.chooseSources({
              target: target.id,
              extra: r.sources
                .filter((f) => f.id !== entry && selected.has(f.id))
                .map((f) => f.id),
            });
            open(target);
          }}
        >
          {t("Use selection")}
        </button>
      </fieldset>
    </section>
  );
}
