import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Copy, Download } from "lucide-react";
import {
  asciiText,
  findBytes,
  hexText,
  isPrintable,
  offsetLabel,
  parseBytes,
  parseOffset,
  scrollToRow,
  toHex,
  valuesAt,
  visibleRows,
} from "../../hex";
import { IconButton } from "../common";
import { fileSize, type FileViewProps, type FileViewType } from "../fileViews";
import "./hex.css";
import { formatNumber, msg, plural, t } from "../../i18n/translate";
import { useCurrentLanguage } from "../../i18n/useLanguage";

const none = new Uint8Array();
const byteKind = (byte: number) =>
  byte === 0 ? "zero" : isPrintable(byte) ? undefined : "other";

// The selection runs from the anchor, where it began, to the cursor.
type Selection = { anchor: number; cursor: number };

// `from` and `to` are the selected part of this row, and `cursor` is set only in
// the row that has it, so that moving the cursor redraws few rows.
const HexRow = memo(function HexRow({
  id,
  bytes,
  start,
  columns,
  from,
  to,
  cursor,
}: {
  id: string;
  bytes: Uint8Array;
  start: number;
  columns: number;
  from: number;
  to: number;
  cursor?: number;
}) {
  useCurrentLanguage();
  const offsets = Array.from(
    { length: Math.min(columns, bytes.length - start) },
    (_, i) => start + i,
  );
  const look = (offset: number) => ({
    "data-offset": offset,
    "data-kind": byteKind(bytes[offset]),
    "data-selected": (offset >= from && offset <= to) || undefined,
    "data-cursor": offset === cursor || undefined,
  });
  return (
    <div className="hex-row" role="row" aria-rowindex={start / columns + 2}>
      <span className="hex-offset" role="rowheader">
        {offsetLabel(start)}
      </span>
      <span className="hex-bytes" role="presentation">
        {offsets.map((offset) => (
          <span
            key={offset}
            id={`${id}-${offset}`}
            role="gridcell"
            aria-selected={offset >= from && offset <= to}
            {...look(offset)}
          >
            {toHex(bytes[offset])}
          </span>
        ))}
      </span>
      <span className="hex-text" aria-hidden="true">
        {offsets.map((offset) => (
          <span key={offset} {...look(offset)}>
            {asciiText(bytes[offset])}
          </span>
        ))}
      </span>
    </div>
  );
});

/** Shows any file as bytes. It only reads: the file itself never changes. */
function HexView({ file, download, tools }: FileViewProps) {
  const bytes = file.bytes ?? none;
  const id = useId();
  const grid = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLDivElement>(null);
  const offsetField = useRef<HTMLInputElement>(null);
  const findField = useRef<HTMLInputElement>(null);
  const [layout, setLayout] = useState({
    columns: 16,
    rowHeight: 22,
    viewport: 0,
  });
  const [scrollTop, setScrollTop] = useState(0);
  const [selection, setSelection] = useState<Selection>({
    anchor: 0,
    cursor: 0,
  });
  const [offsetText, setOffsetText] = useState("");
  const [query, setQuery] = useState("");
  const [queryKind, setQueryKind] = useState<"text" | "hex">("text");
  const [little, setLittle] = useState(true);
  const [message, setMessage] = useState("");

  // The file can become shorter while it is open.
  const last = Math.max(0, bytes.length - 1);
  const cursor = Math.min(selection.cursor, last);
  const anchor = Math.min(selection.anchor, last);
  const from = Math.min(anchor, cursor);
  const to = Math.max(anchor, cursor);
  const count = bytes.length ? to - from + 1 : 0;

  const { columns, rowHeight, viewport } = layout;
  const scroller = {
    rows: Math.ceil(bytes.length / columns),
    rowHeight,
    viewport,
  };
  const { height, first, end, shift } = visibleRows(scroller, scrollTop);

  // The font size, the zoom and the panels around the view all change how many
  // bytes fit. The probe is as large as one row of 16 bytes.
  useLayoutEffect(() => {
    const measure = () => {
      const row = probe.current!.getBoundingClientRect();
      const { clientWidth, clientHeight } = grid.current!;
      if (!row.height) return;
      setLayout({
        columns: clientWidth >= row.width ? 16 : 8,
        rowHeight: row.height,
        viewport: Math.max(row.height, clientHeight - row.height),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(probe.current!);
    observer.observe(grid.current!);
    return () => observer.disconnect();
  }, []);

  // Keep the cursor in view when it moves or when the rows change size.
  useLayoutEffect(() => {
    const element = grid.current!;
    if (!viewport) return;
    element.scrollTop = scrollToRow(
      scroller,
      element.scrollTop,
      Math.floor(cursor / columns),
    );
  }, [selection, columns, rowHeight]);

  function select(next: number, extend = false) {
    const target = Math.max(0, Math.min(last, next));
    setSelection({ anchor: extend ? anchor : target, cursor: target });
    setMessage("");
  }

  function goToOffset() {
    const offset = parseOffset(offsetText);
    if (offset === undefined)
      return setMessage(t("Enter an offset in hex, such as 1F0."));
    if (offset > last)
      return setMessage(
        t("The last offset in this file is {last}.", {
          last: offsetLabel(last),
        }),
      );
    select(offset);
  }

  function find(backward = false) {
    if (!query) return findField.current?.focus();
    const pattern =
      queryKind === "hex" ? parseBytes(query) : new TextEncoder().encode(query);
    if (!pattern)
      return setMessage(
        t("Enter two hex digits for each byte, such as 7F 45."),
      );
    // Stay on a match at the cursor unless it is already selected.
    const onMatch =
      count === pattern.length && findBytes(bytes, pattern, from) === from;
    const start = backward ? from - 1 : onMatch ? from + 1 : from;
    const found = findBytes(bytes, pattern, start, backward);
    if (found < 0) return setMessage(t("No match in this file."));
    setSelection({ anchor: found + pattern.length - 1, cursor: found });
    setMessage("");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        hexText(bytes.subarray(from, to + 1)),
      );
      setMessage(
        plural(count, "Copied {count} byte.", "Copied {count} bytes."),
      );
    } catch {
      setMessage(
        t("Clipboard unavailable. Allow clipboard access and try again."),
      );
    }
  }

  function onGridKey(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (e.altKey) return;
    const page = Math.max(1, Math.floor(viewport / rowHeight) - 1) * columns;
    const column = cursor % columns;
    // Up, down and paging keep the column, also at both ends of the file.
    const lowest = last - ((last - column) % columns);
    const vertical = (distance: number) =>
      Math.max(column, Math.min(lowest, cursor + distance));
    const moves: Record<string, number> = {
      ArrowLeft: cursor - 1,
      ArrowRight: cursor + 1,
      ArrowUp: vertical(-columns),
      ArrowDown: vertical(columns),
      PageUp: vertical(-page),
      PageDown: vertical(page),
      Home: mod ? 0 : cursor - column,
      End: mod ? last : cursor - column + columns - 1,
    };
    const key = e.key.toLowerCase();
    if (e.key in moves && (!mod || e.key === "Home" || e.key === "End"))
      select(moves[e.key], e.shiftKey);
    else if (mod && !e.shiftKey && key === "a")
      setSelection({ anchor: last, cursor: 0 });
    else if (mod && !e.shiftKey && key === "c") void copy();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  function onViewKey(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    const field = { f: findField, g: offsetField }[e.key.toLowerCase()];
    if (!field) return;
    e.preventDefault();
    field.current?.focus();
    field.current?.select();
  }

  function onMouse(e: MouseEvent, extend: boolean) {
    const cell = (e.target as Element).closest<HTMLElement>("[data-offset]");
    if (cell) select(Number(cell.dataset.offset), extend);
  }

  const values = useMemo(
    () => valuesAt(bytes, from, little),
    [bytes, from, little],
  );
  const rows = [];
  for (let row = first; row < end; row++) {
    const start = row * columns;
    const stop = start + columns - 1;
    const touched = count > 0 && from <= stop && to >= start;
    rows.push(
      <HexRow
        key={start}
        id={id}
        bytes={bytes}
        start={start}
        columns={columns}
        from={touched ? Math.max(from, start) : -1}
        to={touched ? Math.min(to, stop) : -1}
        cursor={cursor >= start && cursor <= stop ? cursor : undefined}
      />,
    );
  }

  const toolbar = (
    <div className="hex-tools">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          goToOffset();
        }}
      >
        <input
          ref={offsetField}
          className="hex-go"
          aria-label={t("Go to offset")}
          title={t("Go to offset, in hex (Ctrl+G)")}
          placeholder={t("Go to offset")}
          spellCheck={false}
          value={offsetText}
          onChange={(e) => setOffsetText(e.target.value)}
        />
      </form>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          find();
        }}
      >
        <select
          aria-label={t("Find as")}
          value={queryKind}
          onChange={(e) => setQueryKind(e.target.value as "text" | "hex")}
        >
          <option value="text">{t("Text")}</option>
          <option value="hex">{t("Hex")}</option>
        </select>
        <input
          ref={findField}
          aria-label={t("Find in file")}
          title={t("Find (Ctrl+F)")}
          placeholder={queryKind === "hex" ? t("Find 7F 45") : t("Find text")}
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !e.shiftKey) return;
            e.preventDefault();
            find(true);
          }}
        />
        <IconButton
          type="button"
          label={t("Previous match")}
          textLabel={t("Prev")}
          onClick={() => find(true)}
        >
          <ArrowUp />
        </IconButton>
        <IconButton label={t("Next match")} textLabel={t("Next")}>
          <ArrowDown />
        </IconButton>
      </form>
      <span>{fileSize(bytes.length)}</span>
      <span className="hex-message" role="status">
        {message}
      </span>
      <button onClick={download}>
        <Download />
        {t("Download")}
      </button>
    </div>
  );
  return (
    <section className="hex-view" aria-label={file.name} onKeyDown={onViewKey}>
      {tools && createPortal(toolbar, tools)}
      <div className="hex-body">
        <div
          ref={grid}
          className="hex-grid"
          data-columns={columns}
          role="grid"
          aria-label={t("Bytes")}
          aria-readonly="true"
          aria-multiselectable="true"
          aria-rowcount={scroller.rows + 1}
          aria-activedescendant={bytes.length ? `${id}-${cursor}` : undefined}
          tabIndex={0}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          onKeyDown={onGridKey}
          onMouseDown={(e) => {
            if (e.button === 0) onMouse(e, e.shiftKey);
          }}
          onMouseMove={(e) => {
            if (e.buttons === 1) onMouse(e, true);
          }}
        >
          <div className="hex-probe" aria-hidden="true">
            <div ref={probe} />
          </div>
          <div className="hex-row hex-head" role="row" aria-rowindex={1}>
            <span className="hex-offset" role="columnheader">
              {t("Offset")}
            </span>
            <span className="hex-bytes" role="presentation">
              {Array.from({ length: columns }, (_, i) => (
                <span key={i} role="columnheader">
                  {toHex(i)}
                </span>
              ))}
            </span>
            <span className="hex-text" aria-hidden="true">
              {t("Text")}
            </span>
          </div>
          <div style={{ height }} role="presentation">
            <div
              style={{ transform: `translateY(${shift}px)` }}
              role="presentation"
            >
              {rows}
            </div>
          </div>
        </div>
        <aside className="hex-values" aria-label={t("Values at the selection")}>
          <header>
            <b>{offsetLabel(from)}</b>
            <span>
              {plural(
                count,
                "{count} byte selected",
                "{count} bytes selected",
                {
                  count: formatNumber(count),
                },
              )}
            </span>
            <IconButton
              label={t("Copy as hex")}
              textLabel={t("Copy")}
              onClick={copy}
            >
              <Copy />
            </IconButton>
          </header>
          <select
            aria-label={t("Byte order")}
            value={little ? "little" : "big"}
            onChange={(e) => setLittle(e.target.value === "little")}
          >
            <option value="little">{t("Little endian")}</option>
            <option value="big">{t("Big endian")}</option>
          </select>
          <dl>
            {values.map(({ type, value }) => (
              <div key={type}>
                <dt>{type}</dt>
                <dd>{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </section>
  );
}

export default {
  label: msg("Hex"),
  opens: (file) => !!file.bytes,
  View: HexView,
  last: true,
} satisfies FileViewType;
