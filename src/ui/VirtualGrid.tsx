import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import "./virtualGrid.css";
import { t } from "../i18n/translate";

export type GridColumn = { name: string; characters: number; numeric: boolean };
export type GridRow = { line: number; values: string[] };
export type GridCell = { row: GridRow; column: number };

// Browsers limit how tall an element can be. Longer tables scroll in
// proportion instead of one to one.
const tallest = 10_000_000;
// Enough to fill the widest column. The rest of a long value stays out of the page.
const shown = (value: string) => value.slice(0, 200).replaceAll("\n", " ⏎ ");

// The index of the last offset at or before `position`.
function indexAt(offsets: number[], position: number) {
  let low = 0,
    high = offsets.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (offsets[middle] <= position) low = middle;
    else high = middle - 1;
  }
  return low;
}

// A read-only table that only creates the cells in view, so a file with a
// million rows or columns stays fast. A layer that never scrolls covers the
// scrolling area, and every cell is placed on it from the scroll position.
export function VirtualGrid({
  label,
  columns,
  header,
  rows,
  marked,
  selected,
  select,
}: {
  label: string;
  columns: GridColumn[];
  // The line of the row that names the columns, if there is one.
  header?: number;
  rows: GridRow[];
  marked: (value: string) => boolean;
  selected?: GridCell;
  select: (cell?: GridCell) => void;
}) {
  const id = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  // The probe has the height of a row and the width of ten characters.
  const [size, setSize] = useState({ width: 0, height: 0, row: 1, char: 1 });
  useLayoutEffect(() => {
    const element = scroller.current!;
    const measure = () => {
      const { width, height } = probe.current!.getBoundingClientRect();
      setSize({
        width: element.clientWidth,
        height: element.clientHeight,
        row: height || 1,
        char: width / 10 || 1,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(probe.current!);
    return () => observer.disconnect();
  }, []);

  const last = rows.at(-1)?.line ?? 1;
  const gutter = (String(last).length + 3) * size.char;
  const offsets = [0];
  for (const { characters } of columns)
    offsets.push(offsets.at(-1)! + characters * size.char);
  const tableWidth = offsets.at(-1)!;

  const bodyHeight = Math.max(0, size.height - size.row);
  const bodyWidth = Math.max(0, size.width - gutter);
  const fullHeight = rows.length * size.row;
  const scrollHeight = Math.min(fullHeight, tallest);
  const ratio =
    fullHeight > scrollHeight
      ? (fullHeight - bodyHeight) / (scrollHeight - bodyHeight)
      : 1;
  const top = scroll.top * ratio;
  const firstRow = Math.max(0, Math.floor(top / size.row));
  const lastRow = Math.min(
    rows.length,
    Math.ceil((top + bodyHeight) / size.row),
  );
  const firstColumn = indexAt(offsets, scroll.left);
  const lastColumn = Math.min(
    columns.length,
    indexAt(offsets, scroll.left + bodyWidth) + 1,
  );
  const visibleColumns = Array.from(
    { length: Math.max(0, lastColumn - firstColumn) },
    (_, i) => firstColumn + i,
  );
  const place = (column: number) => ({
    left: gutter + offsets[column] - scroll.left,
    width: columns[column].characters * size.char,
  });
  const cellId = (row: GridRow, column: number) =>
    `${id}-${row.line}-${column}`;

  function reveal(row: number, column: number) {
    const element = scroller.current!;
    const rowTop = row * size.row;
    if (rowTop < top) element.scrollTop = rowTop / ratio;
    else if (rowTop + size.row > top + bodyHeight)
      element.scrollTop = Math.ceil((rowTop + size.row - bodyHeight) / ratio);
    if (offsets[column] < scroll.left) element.scrollLeft = offsets[column];
    else if (offsets[column + 1] > scroll.left + bodyWidth)
      element.scrollLeft = Math.min(
        offsets[column],
        Math.ceil(offsets[column + 1] - bodyWidth),
      );
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || !rows.length) return;
    const jump = event.ctrlKey || event.metaKey;
    const page = Math.max(1, Math.floor(bodyHeight / size.row) - 1);
    const lastIndex = rows.length - 1;
    const end = columns.length - 1;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [jump ? -Infinity : -1, 0],
      ArrowDown: [jump ? Infinity : 1, 0],
      ArrowLeft: [0, jump ? -Infinity : -1],
      ArrowRight: [0, jump ? Infinity : 1],
      PageUp: [-page, 0],
      PageDown: [page, 0],
      Home: [jump ? -Infinity : 0, -Infinity],
      End: [jump ? Infinity : 0, Infinity],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const current = selected ? rows.indexOf(selected.row) : -1;
    // The first key only shows where the selection starts.
    const [row, column] =
      selected && current >= 0
        ? [
            Math.min(lastIndex, Math.max(0, current + move[0])),
            Math.min(end, Math.max(0, selected.column + move[1])),
          ]
        : [Math.min(lastIndex, Math.ceil(top / size.row)), firstColumn];
    select({ row: rows[row], column });
    reveal(row, column);
  }

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    const cell = (event.target as Element).closest<HTMLElement>("[data-row]");
    if (event.button !== 0 || !cell) return;
    select({
      row: rows[Number(cell.dataset.row)],
      column: Number(cell.dataset.column),
    });
  }

  return (
    <div
      ref={scroller}
      className="virtual-grid"
      role="grid"
      aria-label={label}
      aria-readonly="true"
      aria-rowcount={rows.length + 1}
      aria-colcount={columns.length + 1}
      aria-activedescendant={
        selected &&
        visibleColumns.includes(selected.column) &&
        rows.slice(firstRow, lastRow).includes(selected.row)
          ? cellId(selected.row, selected.column)
          : undefined
      }
      tabIndex={0}
      onScroll={({ currentTarget }) =>
        setScroll({
          top: currentTarget.scrollTop,
          left: currentTarget.scrollLeft,
        })
      }
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
    >
      <span ref={probe} className="grid-probe" aria-hidden="true">
        0000000000
      </span>
      <div
        role="presentation"
        className="grid-space"
        style={{
          width: gutter + tableWidth,
          height: size.row + scrollHeight,
        }}
      >
        <div
          role="presentation"
          className="grid-layer"
          style={{ width: size.width, height: size.height }}
        >
          {rows.slice(firstRow, lastRow).map((row, i) => {
            const index = firstRow + i;
            return (
              <div
                key={row.line}
                role="row"
                aria-rowindex={index + 2}
                className="grid-row"
                style={{
                  top: size.row + index * size.row - top,
                  width: gutter + tableWidth - scroll.left,
                }}
              >
                {visibleColumns.map((column) => {
                  const value = row.values[column];
                  const active =
                    selected?.row === row && selected.column === column;
                  return (
                    <div
                      key={column}
                      id={cellId(row, column)}
                      role="gridcell"
                      aria-colindex={column + 2}
                      aria-selected={active}
                      data-row={index}
                      data-column={column}
                      className={
                        "grid-cell" +
                        (columns[column].numeric ? " numeric" : "") +
                        (value === undefined ? " missing" : "") +
                        (value && marked(value) ? " marked" : "")
                      }
                      style={place(column)}
                    >
                      {value && shown(value)}
                    </div>
                  );
                })}
                <div
                  role="rowheader"
                  aria-colindex={1}
                  className="grid-line"
                  style={{ width: gutter }}
                >
                  {row.line}
                </div>
              </div>
            );
          })}
          <div
            role="row"
            aria-rowindex={1}
            className="grid-row grid-head"
            style={{ width: size.width }}
          >
            {visibleColumns.map((column) => (
              <div
                key={column}
                role="columnheader"
                aria-colindex={column + 2}
                className={
                  "grid-cell" + (columns[column].numeric ? " numeric" : "")
                }
                title={columns[column].name}
                style={place(column)}
              >
                {shown(columns[column].name)}
              </div>
            ))}
            <div
              role="columnheader"
              aria-label={t("Line")}
              aria-colindex={1}
              className="grid-line"
              style={{ width: gutter }}
            >
              {header}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
