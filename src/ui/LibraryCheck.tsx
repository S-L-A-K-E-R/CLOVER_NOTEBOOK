import { useContext, useEffect, useState } from "react";
import {
  CircleCheck,
  CircleX,
  LoaderCircle,
  RefreshCw,
  Save,
  TriangleAlert,
} from "lucide-react";
import { catalogOf } from "../catalog";
import { checkLibraries } from "../checks/browser";
import {
  checkedLanguage,
  count,
  reportText,
  summary,
  type Report,
} from "../checks/report";
import type { Status } from "../checks/run";
import type { Language } from "../language";
import { err } from "../runtime/protocol";
import { download, Modal, TextOnly } from "./common";
import "./libraryCheck.css";
import { msg, t, translateMessage } from "../i18n/translate";

const marks = {
  works: [CircleCheck, "mint", msg("Works")],
  unavailable: [TriangleAlert, "warning", msg("Not available")],
  broken: [CircleX, "error", msg("Not working")],
} as const;

function Mark({
  status,
  label = t(marks[status][2]),
}: {
  status: Status;
  label?: string;
}) {
  const [Icon, color] = marks[status];
  return useContext(TextOnly) ? (
    <small className={color}>{label}</small>
  ) : (
    <Icon className={color} aria-label={label} />
  );
}

// What needs attention comes first.
const order: Status[] = ["broken", "unavailable", "works"];

function Library({ header, results }: Report) {
  const counts = count(results);
  const status = counts.broken
    ? "broken"
    : counts.unavailable
      ? "unavailable"
      : "works";
  return (
    <details open={status === "broken"}>
      <summary>
        <Mark
          status={status}
          label={
            status === "unavailable" && counts.works ? t("Partial") : undefined
          }
        />
        <b>{header}</b>
        <small>{summary(counts)}</small>
      </summary>
      <ul>
        {results
          .toSorted((a, b) => order.indexOf(a.status) - order.indexOf(b.status))
          .map(({ title, status, detail }) => (
            <li key={title}>
              <Mark status={status} />
              <div>
                <code>{title}</code>
                {detail && (
                  <pre className={marks[status][1]}>
                    {translateMessage(detail)}
                  </pre>
                )}
              </div>
            </li>
          ))}
      </ul>
    </details>
  );
}

export default function LibraryCheck({
  header,
  language,
  c23,
  close,
}: {
  header?: string;
  language: Language;
  c23: boolean;
  close: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [reports, setReports] = useState<Report[]>([]);
  const [activity, setActivity] = useState<string>();
  const [error, setError] = useState<string>();
  const headers = header
    ? [header]
    : catalogOf(language, c23).map((entry) => entry.header);

  // Closing the dialog stops the check.
  useEffect(() => {
    const stop = new AbortController();
    setReports([]);
    setError(undefined);
    setActivity(t("Starting the compiler…"));
    checkLibraries(
      headers,
      stop.signal,
      {
        loading: (percent) =>
          setActivity(t("Loading the compiler… {percent}%", { percent })),
        start: (current) => setActivity(t("Checking {current}…", { current })),
        done: (current, results) =>
          setReports((previous) => [...previous, { header: current, results }]),
      },
      language,
      c23,
    )
      .catch((reason) => {
        if (!stop.signal.aborted) setError(err(reason));
      })
      .finally(() => {
        if (!stop.signal.aborted) setActivity(undefined);
      });
    return () => stop.abort();
  }, [header, language, c23, attempt]);

  const total = summary(count(reports.flatMap((r) => r.results)));
  return (
    <Modal
      title={header ? t("Check {header}", { header }) : t("Check libraries")}
      close={close}
    >
      <div className="library-check">
        <p>
          {t(
            "Each feature runs in a small {language} program in this browser. Your files and sessions are not touched.",
            { language: checkedLanguage(language, c23) },
          )}
        </p>
        {activity && (
          <progress
            aria-label={t("Libraries checked")}
            max={headers.length}
            value={reports.length}
          />
        )}
        <p role="status">
          {activity && <LoaderCircle className="spin" />}
          {activity ??
            (error ? t("The check stopped.") : t("Check complete."))}{" "}
          {total}
        </p>
        {error && <p className="error">{error}</p>}
        <div className="library-check-list">
          {reports.map((report) => (
            <Library key={report.header} {...report} />
          ))}
        </div>
        {!activity && (
          <div className="actions">
            <button
              disabled={!reports.length}
              onClick={() =>
                download(
                  "library-check.txt",
                  reportText(reports, language, c23),
                )
              }
            >
              <Save />
              {t("Save report")}
            </button>
            <button className="primary" onClick={() => setAttempt(attempt + 1)}>
              <RefreshCw />
              {t("Check again")}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
