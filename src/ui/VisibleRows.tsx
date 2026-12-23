import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { interfaceScale } from "./scale";

// Shorter lists are always complete, so they need no measuring.
const alwaysComplete = 100;
// Rows kept ready above and below the visible ones.
const spare = 15;
// The range moves in steps, so that most scrolling renders nothing.
const step = 5;

type Range = { from: number; to: number; height: number; keep: string[] };
const start: Range = { from: 0, to: 60, height: 0, keep: [] };

// What a row shows, to find the widest one without creating it. The indent is in
// design pixels.
type RowText = { text: string; indent: number };
const widestRows = new Set<() => void>();

/** Creates the widest row of every long list, so that it can be measured. */
export function createWidestRows() {
  for (const create of widestRows) create();
}

const same = (a: Range, b: Range) =>
  a.from === b.from &&
  a.to === b.to &&
  a.height === b.height &&
  a.keep.join("\n") === b.keep.join("\n");

function scrollerOf(node: HTMLElement) {
  let parent = node.parentElement!;
  while (
    parent.parentElement &&
    !/auto|scroll/.test(getComputedStyle(parent).overflowY)
  )
    parent = parent.parentElement;
  return parent;
}

// The distance between two rows. Offsets ignore rows that are still moving to a
// new place, but they are whole numbers, so measure across many rows and ignore
// what rounding changes. Otherwise a long list would jump while scrolling.
function rowHeight(marker: HTMLElement, known: number) {
  let longest: HTMLElement[] = [];
  let run: HTMLElement[] = [];
  for (let node = marker.nextElementSibling; node;) {
    if (node instanceof HTMLElement && node.dataset.item !== undefined) {
      if (!node.classList.contains("leaving")) run.push(node);
    } else run = [];
    if (run.length > longest.length) longest = run;
    node = node.nextElementSibling;
  }
  if (longest.length < 2) return 0;
  const height =
    (longest.at(-1)!.offsetTop - longest[0].offsetTop) / (longest.length - 1);
  return Math.abs(height - known) < 0.1 ? known : height;
}

// The rows of a list that scrolls, where all rows have the same height. A long
// list only creates the rows near the visible part and leaves room for the
// others, so a project with thousands of files stays fast.
//
// Each row must have its key as data-item.
export function VisibleRows<T>(props: {
  rows: T[];
  rowKey: (row: T) => string;
  rowText: (row: T) => RowText;
  children: (row: T) => ReactNode;
}) {
  const { rows, rowKey, children } = props;
  return rows.length <= alwaysComplete ? (
    rows.map((row) => <Fragment key={rowKey(row)}>{children(row)}</Fragment>)
  ) : (
    <LongList {...props} />
  );
}

function LongList<T>({
  rows,
  rowKey,
  rowText,
  children,
}: Parameters<typeof VisibleRows<T>>[0]) {
  const top = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState(start);
  const scroll = useRef<HTMLElement>(null);
  const dragged = useRef<string>(undefined);
  const widest = useRef<string>(undefined);
  const measure = useRef(() => start);
  measure.current = () => {
    const marker = top.current!;
    const list = marker.parentElement!;
    const scroller = (scroll.current ??= scrollerOf(marker));
    const height = rowHeight(marker, range.height);
    // Hidden, for example in focus view.
    if (!height) return range;
    const above =
      scroller.getBoundingClientRect().top - marker.getBoundingClientRect().top;
    const first = Math.floor(above / height) - spare;
    const last = Math.ceil((above + scroller.clientHeight) / height) + spare;
    const from = Math.max(0, Math.floor(first / step) * step);
    // A row that is focused or dragged must stay in the page: the browser
    // forgets both when their element goes away.
    const focused = list.ownerDocument.activeElement;
    const row = list.contains(focused)
      ? focused!.closest<HTMLElement>("[data-item]")?.dataset.item
      : undefined;
    return {
      from: Math.min(from, rows.length),
      to: Math.max(0, Math.ceil(last / step) * step),
      height,
      keep: [row, dragged.current, widest.current].filter(
        (key) => key !== undefined,
      ),
    };
  };
  const update = (old: Range) => {
    const next = measure.current();
    return same(old, next) ? old : next;
  };

  const createWidest = useRef(() => {});
  createWidest.current = () => {
    const row = top.current!.parentElement!.querySelector("[data-item]");
    if (!row) return;
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = getComputedStyle(row.querySelector("button") ?? row).font;
    const scale = interfaceScale();
    let most = -1;
    for (const item of rows) {
      const { text, indent } = rowText(item);
      const width = context.measureText(text).width + indent * scale;
      if (width <= most) continue;
      most = width;
      widest.current = rowKey(item);
    }
    flushSync(() => setRange(update));
    // The next render or scroll may drop the row again.
    widest.current = undefined;
  };

  // Every render can change the height of rows or what is above them.
  useLayoutEffect(() => {
    const next = update(range);
    if (next !== range) setRange(next);
  });
  useLayoutEffect(() => {
    const create = () => createWidest.current();
    widestRows.add(create);
    return () => void widestRows.delete(create);
  }, []);
  useLayoutEffect(() => {
    const list = top.current!.parentElement!;
    const scroller = scroll.current!;
    // Before the browser paints, so that no empty space shows.
    const scrolled = () => flushSync(() => setRange(update));
    const resized = new ResizeObserver(() => setRange(update));
    const drag = (e: DragEvent) => {
      dragged.current = (e.target as Element).closest<HTMLElement>(
        "[data-item]",
      )?.dataset.item;
    };
    const drop = () => {
      dragged.current = undefined;
    };
    scroller.addEventListener("scroll", scrolled, { passive: true });
    list.addEventListener("dragstart", drag);
    list.addEventListener("dragend", drop);
    resized.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", scrolled);
      list.removeEventListener("dragstart", drag);
      list.removeEventListener("dragend", drop);
      resized.disconnect();
    };
  }, []);

  const { from, to, height, keep } = range;
  const indices = new Set(rows.slice(from, to).map((_, i) => from + i));
  for (const key of keep) {
    const index = rows.findIndex((row) => rowKey(row) === key);
    // With its neighbors, so that Tab goes from one row to the next.
    if (index >= 0)
      for (const near of [index - 1, index, index + 1])
        if (rows[near]) indices.add(near);
  }
  const shown = [...indices].sort((a, b) => a - b);
  const gap = (count: number) => ({ height: count * height });
  return (
    <>
      <div ref={top} aria-hidden="true" />
      {shown.map((index, i) => {
        const missing = index - (i ? shown[i - 1] + 1 : 0);
        return (
          <Fragment key={rowKey(rows[index])}>
            {missing > 0 && <div aria-hidden="true" style={gap(missing)} />}
            {children(rows[index])}
          </Fragment>
        );
      })}
      <div
        aria-hidden="true"
        style={gap(rows.length - 1 - (shown.at(-1) ?? -1))}
      />
    </>
  );
}
