import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  TriangleAlert,
} from "lucide-react";
import {
  openPaths,
  parseJson,
  position,
  visibleRows,
  type JsonNode,
  type JsonRow,
} from "../../json";
import { basename } from "../../paths";
import type { FileViewProps, FileViewType } from "../fileViews";
import { IconButton } from "../common";
import { Rearrange } from "../Rearrange";
import "./json.css";
import { formatNumber, msg, plural, t } from "../../i18n/translate";

// How many rows a file shows when it is first opened.
const initialRows = 200;
// Rows drawn above and below the visible ones, so scrolling shows no gaps.
const spareRows = 12;
// A longer value is cut here. The text editor shows all of it.
const longestValue = 400;

// Keeps what was open and the scroll position while the text or another tab
// is shown. Only for this visit, like the editor's undo history.
type Place = { open: ReadonlySet<string>; active: string; top: number };
const places = new Map<string, Place>();

function JsonTree(props: FileViewProps) {
  const { file, showText } = props;
  const result = useMemo(() => parseJson(file.source), [file.source]);
  if ("root" in result)
    return <Tree {...props} key={file.id} root={result.root} />;
  return (
    <section className="file-view" aria-label={file.name}>
      <TriangleAlert />
      {"error" in result ? (
        <>
          <h2>
            {t("{name} is not valid JSON", { name: basename(file.name) })}
          </h2>
          <p>
            {t("Line {line}, column {col}: {error}.", {
              line: result.line,
              col: result.col,
              error: result.error,
            })}
          </p>
          <button
            className="primary"
            onClick={() => showText(result.line, result.col)}
          >
            {t("Go to the error")}
          </button>
        </>
      ) : (
        <>
          <h2>
            {t("{name} is too large for the tree", {
              name: basename(file.name),
            })}
          </h2>
          <p>
            {t("{tooLarge} You can still read and edit it as text.", {
              tooLarge: result.tooLarge,
            })}
          </p>
          <button className="primary" onClick={() => showText()}>
            {t("Show the text")}
          </button>
        </>
      )}
    </section>
  );
}

function Tree({
  file,
  root,
  tools,
  showText,
}: FileViewProps & { root: JsonNode }) {
  const [saved] = useState(() => places.get(file.id));
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => saved?.open ?? openPaths(root, initialRows),
  );
  const [active, setActive] = useState(saved?.active ?? "");
  const [visible, setVisible] = useState({ from: 0, to: 60 });
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => visibleRows(root, open), [root, open]);
  // An edit or a closed parent can remove the active row.
  const current = Math.max(
    0,
    rows.findIndex((row) => row.path === active),
  );
  const rowHeight = () => list.current!.offsetHeight / rows.length;

  // Only the rows in view are drawn, so a list of 100,000 items stays quick.
  function measure() {
    const { scrollTop, clientHeight } = scroller.current!;
    const from = Math.floor(scrollTop / rowHeight()) - spareRows;
    const to = Math.ceil((scrollTop + clientHeight) / rowHeight()) + spareRows;
    setVisible((old) =>
      old.from === from && old.to === to ? old : { from, to },
    );
  }
  useLayoutEffect(() => {
    if (saved) scroller.current!.scrollTop = saved.top;
  }, []);
  useLayoutEffect(measure, [rows]);
  const latest = useRef(measure);
  latest.current = measure;
  useEffect(() => {
    const observer = new ResizeObserver(() => latest.current());
    observer.observe(scroller.current!);
    observer.observe(list.current!);
    return () => observer.disconnect();
  }, []);

  const place = useRef<Place>(null!);
  place.current = { open, active, top: place.current?.top ?? saved?.top ?? 0 };
  useEffect(
    () => () => {
      places.delete(file.id);
      places.set(file.id, place.current);
      if (places.size > 30) places.delete(places.keys().next().value!);
    },
    [],
  );

  function toggle(row: JsonRow, show = !open.has(row.path)) {
    const next = new Set(open);
    if (show) next.add(row.path);
    else next.delete(row.path);
    setOpen(next);
  }
  function goToText(row: JsonRow) {
    const { line, col } = position(file.source, row.node.offset);
    showText(line, col);
  }
  function select(index: number) {
    const target = Math.min(rows.length - 1, Math.max(0, index));
    setActive(rows[target].path);
    const box = scroller.current!;
    const height = rowHeight();
    const top = target * height;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + height > box.scrollTop + box.clientHeight)
      box.scrollTop = top + height - box.clientHeight;
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const row = rows[current];
    const hasItems = !!row.node.children?.length;
    const isOpen = hasItems && open.has(row.path);
    const page = Math.floor(scroller.current!.clientHeight / rowHeight()) - 1;
    const moves: Record<string, number> = {
      ArrowUp: current - 1,
      ArrowDown: current + 1,
      PageUp: current - page,
      PageDown: current + page,
      Home: 0,
      End: rows.length - 1,
    };
    if (e.key in moves) select(moves[e.key]);
    else if (e.key === "ArrowRight") {
      if (isOpen) select(current + 1);
      else if (hasItems) toggle(row, true);
    } else if (e.key === "ArrowLeft") {
      if (isOpen) toggle(row, false);
      else if (row.depth)
        select(
          rows.findLastIndex((r, i) => i < current && r.depth < row.depth),
        );
    } else if (e.key === "Enter" || e.key === " ") {
      if (hasItems) toggle(row);
      else if (e.key === "Enter") goToText(row);
    } else return;
    e.preventDefault();
  }

  const from = Math.max(0, visible.from);
  const drawn = rows
    .slice(from, visible.to)
    .map((row, i) => ({ row, index: from + i }));
  // Assistive technology follows the active row, so it is always drawn.
  if (!drawn.some(({ index }) => index === current))
    drawn.push({ row: rows[current], index: current });

  return (
    <div
      ref={scroller}
      className="json-tree"
      role="tree"
      tabIndex={0}
      aria-label={file.name}
      aria-activedescendant={`json-row-${current}`}
      onKeyDown={onKeyDown}
      onScroll={(e) => {
        place.current.top = e.currentTarget.scrollTop;
        measure();
      }}
    >
      {tools &&
        createPortal(
          <>
            <IconButton
              label={t("Expand all")}
              textLabel={t("Expand")}
              onClick={() => setOpen(openPaths(root))}
            >
              <ChevronsUpDown />
            </IconButton>
            <IconButton
              label={t("Collapse all")}
              textLabel={t("Collapse")}
              onClick={() => setOpen(new Set())}
            >
              <ChevronsDownUp />
            </IconButton>
          </>,
          tools,
        )}
      <div
        ref={list}
        role="presentation"
        style={{ "--rows": rows.length } as React.CSSProperties}
      >
        {/* Only folding changes the number of rows, not scrolling. */}
        <Rearrange order={String(rows.length)}>
          {drawn.map(({ row, index }) => (
            <Row
              key={row.path}
              row={row}
              index={index}
              open={open.has(row.path)}
              active={index === current}
              onClick={() => {
                setActive(row.path);
                if (row.node.children?.length) toggle(row);
              }}
              onDoubleClick={() => {
                if (!row.node.children?.length) goToText(row);
              }}
            />
          ))}
        </Rearrange>
      </div>
    </div>
  );
}

function Row({
  row,
  index,
  open,
  active,
  onClick,
  onDoubleClick,
}: {
  row: JsonRow;
  index: number;
  open: boolean;
  active: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
}) {
  const { node } = row;
  const count = node.children?.length;
  const name = node.key ?? (row.inArray ? row.index : undefined);
  return (
    <div
      id={`json-row-${index}`}
      data-item={row.path}
      className={"json-row" + (active ? " active" : "")}
      role="treeitem"
      aria-level={row.depth + 1}
      aria-posinset={row.index + 1}
      aria-setsize={row.siblings}
      aria-expanded={count ? open : undefined}
      aria-selected={active}
      title={count ? undefined : t("Double-click to show in the text")}
      style={{ "--row": index, "--depth": row.depth } as React.CSSProperties}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      <span className="json-arrow">
        {!!count && (open ? <ChevronDown /> : <ChevronRight />)}
      </span>
      {name !== undefined && (
        <span className={node.key ? "json-key" : "json-index"}>{name}: </span>
      )}
      {node.children ? (
        <span className="json-summary">
          {node.type === "object" ? "{ " : "[ "}
          {!!count &&
            (node.type === "object"
              ? plural(count, "{count} field", "{count} fields", {
                  count: formatNumber(count),
                })
              : plural(count, "{count} item", "{count} items", {
                  count: formatNumber(count),
                })) + " "}
          {node.type === "object" ? "}" : "]"}
        </span>
      ) : (
        <span className={"json-" + node.type}>
          {node.text.length > longestValue
            ? node.text.slice(0, longestValue) + "…"
            : node.text}
        </span>
      )}
    </div>
  );
}

export default {
  label: msg("Tree"),
  opens: (file) => !file.bytes && /\.json$/i.test(file.name),
  View: JsonTree,
} satisfies FileViewType;
