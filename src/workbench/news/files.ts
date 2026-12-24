import { locale } from "../../i18n/translate.ts";
// What the file name of an update says: "2026-12-23-0143-glass.tsx" is from
// December 23, at 01:43. The time only puts updates of one day in order.
const pattern = /(\d{4}-\d{2}-\d{2})-(\d{4})-([a-z0-9-]+)\.tsx$/;

export function readFileName(path: string) {
  const parts = pattern.exec(path);
  if (!parts)
    throw Error(`Name this update like 2026-12-23-0143-glass.tsx: ${path}`);
  const [, date, time, id] = parts;
  return { date, time, id };
}

export const newestFirst = (paths: string[]) => paths.toSorted().reverse();

export const formatNewsDate = (date: string) =>
  new Date(date + "T00:00:00Z").toLocaleDateString(locale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
