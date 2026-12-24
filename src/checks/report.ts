// Counts and describes the results of a library check.
import { languageNames, type Language } from "../language.ts";
import type { Result, Status } from "./run.ts";
import { formatNumber, t } from "../i18n/translate.ts";

export type Report = { header: string; results: Result[] };
export type Counts = Record<Status, number>;

// Count features rather than checks. One check can cover several names.
export function count(results: Result[]) {
  const counts: Counts = { works: 0, broken: 0, unavailable: 0 };
  for (const { status, names } of results) counts[status] += names.length;
  return counts;
}

export function summary({ works, broken, unavailable }: Counts) {
  return [
    works && t("{count} working", { count: formatNumber(works) }),
    unavailable &&
      t("{count} not available", { count: formatNumber(unavailable) }),
    broken && t("{count} not working", { count: formatNumber(broken) }),
  ]
    .filter(Boolean)
    .join(" · ");
}

export const checkedLanguage = (language: Language, c23: boolean) =>
  language === "c" && c23 ? "C23" : languageNames[language];

const labels: Record<Status, string> = {
  works: "WORKS",
  broken: "NOT WORKING",
  unavailable: "NOT AVAILABLE",
};
export function reportText(reports: Report[], language: Language, c23 = false) {
  const all = summary(count(reports.flatMap((r) => r.results)));
  return [
    `Library check in ${checkedLanguage(language, c23)} · ${all}`,
    ...reports.map(({ header, results }) =>
      [
        `${header} · ${summary(count(results))}`,
        ...results.map(
          ({ title, status, detail }) =>
            `  ${labels[status]}  ${title}` +
            (detail ? "\n    " + detail.replaceAll("\n", "\n    ") : ""),
        ),
      ].join("\n"),
    ),
  ].join("\n\n");
}
