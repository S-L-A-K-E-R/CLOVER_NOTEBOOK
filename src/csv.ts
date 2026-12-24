import { msg } from "./i18n/translate.ts";

// Reads delimiter-separated text for the table view. It never writes: the
// file's own text stays the only copy that people edit.

export const separators = [
  // In order of preference when a sample fits several equally well. "1,5;2,5"
  // is two decimal numbers, so the comma comes last.
  { value: "\t", name: msg("Tab") },
  { value: ";", name: msg("Semicolon") },
  { value: "|", name: msg("Pipe") },
  { value: ",", name: msg("Comma") },
];
export const isCsv = (name: string) => /\.(csv|tsv)$/i.test(name);

export type CsvRow = {
  // Where the row starts in the file, from 1. Quoted values can span lines.
  line: number;
  values: string[];
};
export type Csv = {
  rows: CsvRow[];
  // The line of a quote that is never closed.
  openQuote?: number;
};

const NEWLINE = 10;
const QUOTE = 34;

/** Reads text with "\n" line endings, following RFC 4180 where it can. */
export function parseCsv(
  source: string,
  separator: string,
  maxRows = Infinity,
): Csv {
  const split = separator.charCodeAt(0);
  const rows: CsvRow[] = [];
  let openQuote: number | undefined;
  let at = 0;
  let line = 1;
  while (at < source.length && rows.length < maxRows) {
    const row: CsvRow = { line, values: [] };
    for (;;) {
      let value = "";
      // A quote only has a meaning at the start of a value.
      if (source.charCodeAt(at) === QUOTE) {
        const start = at + 1;
        let end = source.indexOf('"', start);
        while (end >= 0 && source.charCodeAt(end + 1) === QUOTE)
          end = source.indexOf('"', end + 2);
        if (end < 0) {
          openQuote = line;
          end = source.length;
        }
        value = source.slice(start, end).replaceAll('""', '"');
        for (
          let next = source.indexOf("\n", start);
          next >= 0 && next < end;
          next = source.indexOf("\n", next + 1)
        )
          line++;
        at = Math.min(end + 1, source.length);
      }
      const start = at;
      while (at < source.length) {
        const code = source.charCodeAt(at);
        if (code === split || code === NEWLINE) break;
        at++;
      }
      row.values.push(value + source.slice(start, at));
      if (at >= source.length || source.charCodeAt(at) === NEWLINE) break;
      at++;
    }
    at++;
    line++;
    rows.push(row);
  }
  return { rows, openQuote };
}

export const isBlank = ({ values }: CsvRow) =>
  values.length === 1 && !values[0].trim();

/** The separator that splits the first rows most evenly. */
export function detectSeparator(source: string) {
  let best = ",";
  let bestShare = 0;
  for (const { value } of separators) {
    const rows = parseCsv(source, value, 100).rows.filter(
      (row) => !isBlank(row),
    );
    const counts = new Map<number, number>();
    for (const { values } of rows)
      if (values.length > 1)
        counts.set(values.length, (counts.get(values.length) ?? 0) + 1);
    const share = Math.max(0, ...counts.values()) / rows.length;
    if (share > bestShare) {
      best = value;
      bestShare = share;
    }
  }
  return best;
}

// Also what printf writes for special values, and decimal commas.
export const isNumber = (value: string) =>
  /^\s*[+-]?(\d+([.,]\d*)?|[.,]\d+)(e[+-]?\d+)?\s*%?\s*$/i.test(value) ||
  /^\s*[+-]?(nan|inf|infinity)\s*$/i.test(value);

/** Whether the first row looks like column names. */
export const hasHeader = ({ rows }: Csv) =>
  rows.length > 1 &&
  rows[0].values.every((value) => value.trim() && !isNumber(value));

export type Column = {
  name: string;
  // Characters in the longest value.
  length: number;
  numeric: boolean;
};

// A, B … Z, AA, as in a spreadsheet.
export function columnLetters(index: number): string {
  const last = String.fromCharCode(65 + (index % 26));
  return index < 26 ? last : columnLetters(Math.floor(index / 26) - 1) + last;
}

export function describeColumns(rows: CsvRow[], names?: string[]): Column[] {
  const columns: (Column & { filled: boolean })[] = [];
  const add = (name = "") => {
    name = name.trim() || columnLetters(columns.length);
    columns.push({ name, length: name.length, numeric: true, filled: false });
  };
  names?.forEach(add);
  for (const { values } of rows)
    for (let i = 0; i < values.length; i++) {
      if (i === columns.length) add();
      const column = columns[i];
      const value = values[i];
      if (value.length > column.length) column.length = value.length;
      if (value && column.numeric) {
        column.filled = true;
        column.numeric = isNumber(value);
      }
    }
  return columns.map(({ filled, ...column }) => ({
    ...column,
    numeric: column.numeric && filled,
  }));
}

/** Rows whose number of values differs from the first row. */
export function unevenRows({ rows }: Csv) {
  const expected = rows[0]?.values.length;
  return rows.filter((row) => row.values.length !== expected && !isBlank(row));
}

/** Rows with a value that contains the text, in any case. */
export function filterRows(rows: CsvRow[], text: string) {
  const wanted = text.toLowerCase();
  return wanted
    ? rows.filter(({ values }) =>
        values.some((value) => value.toLowerCase().includes(wanted)),
      )
    : rows;
}
