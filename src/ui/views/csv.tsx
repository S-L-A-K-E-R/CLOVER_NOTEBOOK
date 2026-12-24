import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { FileInput, TriangleAlert, X } from "lucide-react";
import {
  describeColumns,
  detectSeparator,
  filterRows,
  hasHeader,
  isCsv,
  parseCsv,
  separators,
  unevenRows,
} from "../../csv";
import { IconButton } from "../common";
import type { FileViewProps, FileViewType } from "../fileViews";
import { VirtualGrid, type GridCell } from "../VirtualGrid";
import "./csv.css";
import { currentLanguage, msg, plural, t } from "../../i18n/translate";

const grouped = (n: number) => n.toLocaleString(currentLanguage());
const countRows = (n: number) =>
  plural(n, "{count} row", "{count} rows", { count: grouped(n) });
const countColumns = (n: number) =>
  plural(n, "{count} column", "{count} columns", { count: grouped(n) });
const countValues = (n: number) =>
  plural(n, "{count} value", "{count} values", { count: grouped(n) });
// Longer values are cut in the table and shown in full below it.
const widest = 40;
const longestShown = 20_000;

// A table for reading CSV and TSV files. Editing happens in the text editor.
function CsvView({ file, tools, showText }: FileViewProps) {
  const [separatorChoice, chooseSeparator] = useState("");
  const [headerChoice, chooseHeader] = useState<boolean>();
  const [filter, setFilter] = useState("");
  const [selected, select] = useState<GridCell>();
  const filterField = useRef<HTMLInputElement>(null);

  const detected = useMemo(() => detectSeparator(file.source), [file.source]);
  const separator = separatorChoice || detected;
  const csv = useMemo(
    () => parseCsv(file.source, separator),
    [file.source, separator],
  );
  const header = headerChoice ?? hasHeader(csv);
  const names = header ? csv.rows[0] : undefined;
  const rows = useMemo(
    () => (header ? csv.rows.slice(1) : csv.rows),
    [csv, header],
  );
  const columns = useMemo(
    () =>
      describeColumns(rows, names?.values).map((column) => ({
        ...column,
        characters: Math.min(widest, Math.max(4, column.length)) + 3,
      })),
    [rows, names],
  );
  const uneven = useMemo(() => unevenRows(csv), [csv]);
  // Typing stays quick while a large table catches up.
  const wanted = useDeferredValue(filter);
  const found = useMemo(() => filterRows(rows, wanted), [rows, wanted]);

  // The browser's own search would miss the rows that are out of view.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "f" ||
        document.querySelector("dialog[open]")
      )
        return;
      event.preventDefault();
      filterField.current?.focus();
      filterField.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = selected?.row.values[selected.column];
  const openText = () => selected && showText(selected.row.line);
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) openText();
    else if (event.key === "Escape" && selected) select(undefined);
    else if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "c" &&
      value !== undefined &&
      !getSelection()?.toString()
    )
      void navigator.clipboard.writeText(value);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div className="csv-view">
      {tools &&
        createPortal(
          <>
            <select
              className="csv-separator"
              aria-label={t("Column separator")}
              value={separator}
              onChange={(e) => {
                chooseSeparator(e.target.value);
                select(undefined);
              }}
            >
              {separators.map(({ value, name }) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
            <label className="csv-header">
              <input
                type="checkbox"
                checked={header}
                onChange={(e) => {
                  chooseHeader(e.target.checked);
                  select(undefined);
                }}
              />
              {t("Header row")}
            </label>
            <input
              ref={filterField}
              className="csv-filter"
              type="search"
              aria-label={t("Filter rows")}
              placeholder={t("Filter rows")}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                select(undefined);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Escape" || !filter) return;
                e.stopPropagation();
                setFilter("");
              }}
            />
          </>,
          tools,
        )}
      {rows.length ? (
        <div
          className="csv-table"
          onKeyDown={onKeyDown}
          onDoubleClick={(e) => {
            if ((e.target as Element).closest('[role="gridcell"]')) openText();
          }}
        >
          <VirtualGrid
            label={file.name}
            columns={columns}
            header={names?.line}
            rows={found}
            marked={(value) =>
              !!wanted && value.toLowerCase().includes(wanted.toLowerCase())
            }
            selected={selected}
            select={select}
          />
        </div>
      ) : (
        <p className="csv-empty">
          {names
            ? t("This file only has a header row.")
            : t("This file is empty. Switch to Text to add rows.")}
        </p>
      )}
      {selected && (
        <section className="csv-value" aria-label={t("Selected value")}>
          <strong>{columns[selected.column]?.name}</strong>
          <code>
            {value === undefined ? (
              <i>{t("No value: this row is shorter")}</i>
            ) : value === "" ? (
              <i>{t("Empty")}</i>
            ) : value.length > longestShown ? (
              value.slice(0, longestShown) + "…"
            ) : (
              value
            )}
          </code>
          <IconButton
            label={t("Edit line {line} as text", { line: selected.row.line })}
            textLabel={t("Edit")}
            onClick={openText}
          >
            <FileInput />
          </IconButton>
          <IconButton
            label={t("Close value")}
            onClick={() => select(undefined)}
          >
            <X />
          </IconButton>
        </section>
      )}
      <div className="csv-status">
        <span role="status">
          {wanted
            ? t("{found} of {rows}", {
                found: grouped(found.length),
                rows: countRows(rows.length),
              })
            : countRows(rows.length)}{" "}
          · {countColumns(columns.length)}
        </span>
        {csv.openQuote !== undefined ? (
          <button
            className="csv-warning"
            onClick={() => showText(csv.openQuote)}
          >
            <TriangleAlert />
            {t("The quote on line {line} is never closed", {
              line: csv.openQuote,
            })}
          </button>
        ) : (
          uneven.length > 0 && (
            <button
              className="csv-warning"
              onClick={() => showText(uneven[0].line)}
            >
              <TriangleAlert />
              {uneven.length === 1
                ? t("Line {line} has {values}, not {expected}", {
                    line: uneven[0].line,
                    values: countValues(uneven[0].values.length),
                    expected: csv.rows[0].values.length,
                  })
                : t("{rows} don’t have {values}, first on line {line}", {
                    rows: countRows(uneven.length),
                    values: countValues(csv.rows[0].values.length),
                    line: uneven[0].line,
                  })}
            </button>
          )
        )}
      </div>
    </div>
  );
}

export default {
  label: msg("Table"),
  opens: (file) => !file.bytes && isCsv(file.name),
  View: CsvView,
} satisfies FileViewType;
