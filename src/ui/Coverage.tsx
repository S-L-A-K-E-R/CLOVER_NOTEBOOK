import { useMemo, useState } from "react";
import type { Coverage as Report } from "../runtime/coverage";
import "./coverage.css";
import { msg, t } from "../i18n/translate";

const statusNames = {
  covered: msg("covered"),
  partial: msg("partial"),
  missed: msg("missed"),
};

export function Coverage({
  report,
  jump,
}: {
  report: Report;
  jump: (cell: number, line: number) => void;
}) {
  const [gaps, filter] = useState(false);
  const { lines, file } = report;
  const sources = useMemo(
    () => (file.cells ?? [file]).map((unit) => unit.source.split("\n")),
    [file],
  );
  const [limit, more] = useState(300);
  const selected = lines.filter((l) => !gaps || l.status !== "covered");
  const reached = lines.filter((l) => l.hits).length;
  const percent = Math.round((reached * 100) / lines.length);
  const branches = lines.flatMap((l) => l.outcomes);
  const seen = branches.reduce(
    (n, b) => n + Number(b.yes > 0) + Number(b.no > 0),
    0,
  );
  return (
    <section className="coverage-report" aria-label={t("Code coverage")}>
      <div className="coverage-summary">
        <strong>{percent}%</strong>
        <progress
          value={reached}
          max={lines.length}
          aria-label={t("Lines reached")}
        />
        <span>
          {t("{reached}/{all} lines reached", {
            reached,
            all: lines.length,
          })}
        </span>
        {branches.length > 0 && (
          <span>
            {t("{seen}/{all} branch outcomes", {
              seen,
              all: branches.length * 2,
            })}
          </span>
        )}
        <label>
          <input
            type="checkbox"
            checked={gaps}
            onChange={(e) => filter(e.target.checked)}
          />
          {t("Missed or partial")}
        </label>
      </div>
      <div className="coverage-rows">
        {selected
          .slice(0, limit)
          .map(({ line, cell, hits, outcomes, status }) => (
            <button
              key={cell + ":" + line}
              className={"coverage-row " + status}
              onClick={() => jump(cell, line)}
            >
              <b>{t(statusNames[status])}</b>
              <span>
                {cell < 0
                  ? file.name
                  : t("Cell {number}", { number: cell + 1 })}{" "}
                · L{line}
              </span>
              <strong>×{hits}</strong>
              {outcomes.map(({ yes, no }, i) => (
                <span key={i}>{t("True {yes} · False {no}", { yes, no })}</span>
              ))}
              <code>{sources[Math.max(0, cell)]?.[line - 1]?.trim()}</code>
            </button>
          ))}
        {selected.length > limit && (
          <button onClick={() => more(limit + 300)}>
            {t("Show more lines")}
          </button>
        )}
        {gaps && lines.every((l) => l.status === "covered") && (
          <p>{t("Every measured line and outcome was reached.")}</p>
        )}
      </div>
    </section>
  );
}
