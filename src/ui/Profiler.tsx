import { useState } from "react";
import type { Profile } from "../runtime/profiler";
import "./profiler.css";

const duration = (ms: number, calls: number) =>
  !calls ? "—" : ms === 0 ? "< tick" : ms.toFixed(3);
export function Profiler({
  report,
  jump,
}: {
  report: Profile;
  jump: (cell: number, line: number) => void;
}) {
  const [sort, order] = useState<"calls" | "self" | "total">("self");
  const elapsed = report.rows.reduce((sum, r) => sum + r.self, 0);
  const calls = report.rows.reduce((sum, r) => sum + r.calls, 0);
  return (
    <section className="profile-report" aria-label="Execution profiler">
      <div className="profile-summary">
        <b>{report.file.name}</b>
        <span>
          {calls} calls · {duration(elapsed, calls)} ms measured
        </span>
        <span>Instrumented run · Input and frame waits excluded</span>
      </div>
      {report.incomplete && (
        <p className="warning">
          Some calls did not return normally. Their times include the interval
          until exit.
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>Function</th>
            {(["calls", "self", "total"] as const).map((key) => (
              <th key={key} aria-sort={sort === key ? "descending" : "none"}>
                <button onClick={() => order(key)}>
                  {key === "self"
                    ? "Self (ms)"
                    : key === "total"
                      ? "Inclusive (ms)"
                      : "Calls"}
                  {sort === key ? " ↓" : ""}
                </button>
              </th>
            ))}
            <th>Self share</th>
          </tr>
        </thead>
        <tbody>
          {[...report.rows]
            .sort((a, b) => b[sort] - a[sort])
            .map((row) => {
              const ratio = elapsed ? row.self / elapsed : 0;
              return (
                <tr key={row.fn}>
                  <td>
                    <button
                      onClick={() => jump(row.cell, row.line)}
                      disabled={!row.line}
                    >
                      <code>{row.line ? row.fn : "Notebook"}</code>
                      {row.line > 0 && (
                        <span>
                          {row.cell < 0 ? "" : "Cell " + (row.cell + 1) + " · "}
                          L{row.line}
                        </span>
                      )}
                    </button>
                  </td>
                  <td>{row.calls}</td>
                  <td>{duration(row.self, row.calls)}</td>
                  <td>{duration(row.total, row.calls)}</td>
                  <td>
                    <progress
                      aria-label={row.fn + " self share"}
                      value={ratio}
                      max={1}
                    />
                    {elapsed ? (ratio * 100).toFixed(1) + "%" : "—"}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
      <p>
        Self excludes measured callees. Inclusive adds them, so recursive calls
        can overlap. “&lt; tick” means no measurable time at the browser’s clock
        resolution. Probes add overhead.
      </p>
    </section>
  );
}
