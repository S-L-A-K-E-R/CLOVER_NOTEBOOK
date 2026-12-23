import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Blocks, LoaderCircle, TriangleAlert, Waypoints } from "lucide-react";
import {
  arrange,
  cardId,
  diagram,
  entry,
  freePosition,
  maxCards,
  maxEdges,
  neighborhood,
  place,
  withPins,
  type Point,
} from "../../codeMap/layout";
import {
  isCall,
  isVariable,
  mapSources,
  type CodeGraph,
  type Site,
} from "../../codeMap/model";
import type { Doc } from "../../model";
import type { EditRequest } from "../../codeMap/map.worker";
import type { readProgram } from "../../visual/read";
import {
  applyVisual,
  sourceDownload,
  visualSource,
} from "../../visual/document";
import { changedLines } from "../../visual/emit";
import { VisualEditor } from "../visual/VisualEditor";
import { basename } from "../../paths";
import { sameSource } from "../../workspace";
import { download, FileIcon, Modal } from "../common";
import type { Location } from "../Sidebar";
import { Canvas } from "./Canvas";
import { Details } from "./Details";

type Cursor = { unit: string; offset?: number; edit?: boolean };

function initialSymbol(graph: CodeGraph, file: Doc, { unit, offset }: Cursor) {
  if (offset !== undefined) {
    const source =
      file.cells?.find((c) => c.id === unit)?.source ?? file.source;
    const before = source.slice(0, offset);
    const line = before.split("\n").length;
    const col = offset - before.lastIndexOf("\n");
    const hit = (site?: Site) =>
      site &&
      (site.cell ?? site.file) === unit &&
      site.line === line &&
      site.col <= col &&
      col <= site.col + site.len;
    const symbol = graph.symbols.find((s) => hit(s.site));
    if (symbol) return symbol;
    const use = graph.references.find((r) => hit(r.site));
    if (use) return graph.symbols[use.to];
    const cell = graph.symbols.find(
      (s) => s.kind === "Cell" && s.site?.cell === unit,
    );
    if (cell) return cell;
  }
  return entry(graph);
}

function Explorer({
  graph,
  file,
  files,
  cursor,
  edit,
  jump,
}: {
  graph: CodeGraph;
  file: Doc;
  files: Map<string, Doc>;
  cursor: Cursor;
  edit: (site: Site) => void;
  jump: (site: Site) => void;
}) {
  const all = useMemo(() => diagram(graph), [graph]);
  const limited = all.cards.size > maxCards || all.edges.length > maxEdges;
  const [selected, inspect] = useState(() =>
    initialSymbol(graph, file, cursor),
  );
  const [variables, showVariables] = useState(true);
  const [focus, showFocus] = useState(limited);
  const [request, reveal] = useState(0);
  const first = useMemo(() => entry(graph).id, [graph]);
  const start = focus ? cardId(selected) : first;
  const layout = useMemo(
    () => arrange(focus ? neighborhood(all, start) : all, start, variables),
    [all, start, variables, focus],
  );
  const [positions, setPositions] = useState(() => new Map<number, Point>());
  const [pins, setPins] = useState(() => new Set<number>());
  const connected = useMemo(
    () => withPins(graph, layout, pins, focus ? start : undefined),
    [graph, layout, pins, focus, start],
  );
  const placed = useMemo(
    () => place(connected, positions),
    [connected, positions],
  );
  function position(id: number, point?: Point) {
    if (graph.symbols[id].owner !== undefined && pins.has(id) !== !!point) {
      const next = new Set(pins);
      if (point) next.add(id);
      else next.delete(id);
      setPins(next);
    }
    setPositions((previous) => {
      const next = new Map(previous);
      if (point) next.set(id, point);
      else next.delete(id);
      return next;
    });
  }
  const pinned = pins.has(selected.id);
  const select = (id: number) => inspect(graph.symbols[id]);
  const { functions, variableCount, calls } = useMemo(
    () => ({
      functions: graph.symbols.filter(
        (s) => s.kind === "Function" || s.kind === "Lambda",
      ).length,
      variableCount: graph.symbols.filter(isVariable).length,
      calls: graph.references.filter(isCall).length,
    }),
    [graph],
  );
  return (
    <>
      <div className="map-panes">
        <Canvas
          request={request}
          diagram={placed}
          position={position}
          reset={() => {
            setPositions(new Map());
            setPins(new Set());
          }}
          selected={selected}
          title={basename(file.name)}
          select={select}
          jump={jump}
          focus={focus}
          limited={limited}
          toggleFocus={() => showFocus(!focus)}
          variables={variables}
          toggleVariables={() => showVariables(!variables)}
        />
        <Details
          key={selected.id}
          selected={selected}
          graph={graph}
          all={all}
          files={files}
          select={(id) => {
            select(id);
            reveal((n) => n + 1);
          }}
          jump={jump}
          edit={
            selected.site?.file === file.id
              ? () => edit(selected.site!)
              : undefined
          }
          pinned={pinned}
          togglePin={() =>
            position(
              selected.id,
              pinned ? undefined : freePosition(placed, cardId(selected)),
            )
          }
        />
      </div>
      <div className="map-summary">
        {focus && (
          <span className="map-count">
            {layout.cards.size} of {all.cards.size} blocks · Search all symbols
          </span>
        )}
        <span>
          {functions} {functions === 1 ? "function" : "functions"} ·{" "}
          {variableCount} {variableCount === 1 ? "variable" : "variables"} ·{" "}
          {calls} call {calls === 1 ? "site" : "sites"}
        </span>
        <span className="fill" />
        <span>
          {limited
            ? "Large map · Showing direct connections"
            : "Drag a variable to pin it · Scroll to zoom · Double-click for source"}
        </span>
      </div>
    </>
  );
}

type Result<Request> = Request extends Doc[]
  ? CodeGraph
  : ReturnType<typeof readProgram>;

// Each mount reads one immutable snapshot. Closing the dialog, changing
// modes or selecting another cell cancels even a long parse.
function Analysis<T extends Doc[] | EditRequest>({
  request,
  children,
}: {
  request: T;
  children: (result: Result<T>) => ReactNode;
}) {
  const [result, receive] = useState<Result<T> | { error: string }>();
  useEffect(() => {
    let worker: Worker | undefined;
    const timer = window.setTimeout(() => {
      stop();
      receive({
        error: "Analysis took too long. Try fewer files or a smaller document.",
      });
    }, 20000);
    function stop() {
      window.clearTimeout(timer);
      worker?.terminate();
    }
    function failed() {
      stop();
      receive({
        error: "Could not load code analysis. Close the dialog and try again.",
      });
    }
    try {
      worker = new Worker(
        new URL("../../codeMap/map.worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.onmessage = ({ data }) => {
        stop();
        receive(data);
      };
      worker.onerror = failed;
      worker.onmessageerror = failed;
      worker.postMessage(request);
    } catch {
      failed();
    }
    return stop;
  }, [request]);
  if (!result)
    return (
      <div className="map-message" role="status">
        <LoaderCircle className="spin" /> Reading source…
      </div>
    );
  if ("error" in result)
    return (
      <div role="alert" className="map-message error">
        {result.error}
      </div>
    );

  return children(result);
}

export default function CodeMap({
  file,
  files,
  project,
  cursor,
  open,
  close,
  indent,
  busy,
  commit,
}: {
  file: Doc;
  files: Doc[];
  project: boolean;
  cursor: Cursor;
  open: (where: Location) => void;
  close: () => void;
  indent: number;
  busy: boolean;
  commit: (patch: (current: Doc) => Doc) => void;
}) {
  // A run can still produce new notebook outputs while this dialog is open.
  // Analyze once, then navigate using the current file only if it still matches.
  const [snapshot] = useState({ file, files });
  const doc = snapshot.file;
  const byId = useMemo(
    () => new Map(snapshot.files.map((f) => [f.id, f])),
    [snapshot],
  );
  const multi =
    !doc.cells &&
    /\.[ch]$/.test(doc.name) &&
    snapshot.files.some((f) => f.id !== doc.id && f.name.endsWith(".c"));
  const [allC, include] = useState(multi && project);
  const [stale, markStale] = useState(false);
  const [editing, showEditor] = useState(!!cursor.edit);
  const [dirty, onDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const [pending, confirm] = useState<"map" | "close">();
  const cells = doc.cells?.filter((c) => c.kind !== "markdown");
  const [unit, choose] = useState(
    cells?.find((c) => c.id === cursor.unit)?.id ?? cells?.[0]?.id ?? doc.id,
  );
  const [line, focus] = useState(() =>
    cursor.offset !== undefined && (!cells || cells.length)
      ? visualSource(doc, unit).slice(0, cursor.offset).split("\n").length
      : undefined,
  );
  const sources = useMemo(
    () => mapSources(doc, snapshot.files, allC),
    [snapshot, doc, allC],
  );
  const request = useMemo(
    () =>
      !doc.cells ||
      doc.cells.some((c) => c.kind !== "markdown" && c.id === unit)
        ? {
            source: visualSource(doc, unit),
            cell: doc.cells?.find((c) => c.id === unit)?.kind === "code",
          }
        : undefined,
    [doc, unit],
  );

  function jump({ file: id, cell, line, col, len }: Site) {
    const current = files.find((f) => f.id === id);
    const original = byId.get(id);
    if (!current || !original || !sameSource(original, current))
      return markStale(true);
    close();
    open({ doc: current, cell, line, col, len });
  }
  function edit(site: Site) {
    choose(site.cell ?? doc.id);
    focus(site.line);
    showEditor(true);
  }
  function leave(action: "map" | "close", discard = false) {
    if (dirty && !discard) return confirm(action);
    if (action === "close") return close();
    confirm(undefined);
    onDirty(false);
    showEditor(false);
    focus(undefined);
  }
  function apply(source: string) {
    if (busy)
      throw Error("Wait for the current run to finish before applying.");
    const patch = (current: Doc) => applyVisual(doc, current, unit, source);
    const changed = patch(file);
    const line = changedLines(visualSource(doc, unit), source).start + 1;
    if (changed !== file)
      commit((current) => (current === file ? changed : patch(current)));
    close();
    open({ doc: changed, cell: doc.cells ? unit : undefined, line });
  }
  return (
    <>
      <Modal
        title={editing ? "Visual editor" : "Code map"}
        close={() => leave("close")}
        wide
        tools={
          <>
            <div className="map-file">
              <FileIcon name={doc.name} />
              <span>{doc.name}</span>
            </div>
            {editing && cells && cells.length > 0 && (
              <select
                className="map-cell"
                aria-label="Source cell"
                disabled={dirty}
                value={unit}
                onChange={(event) => {
                  choose(event.target.value);
                  focus(undefined);
                }}
              >
                {cells.map((cell) => (
                  <option key={cell.id} value={cell.id}>
                    Cell {doc.cells!.indexOf(cell) + 1} · {cell.kind}
                  </option>
                ))}
              </select>
            )}
            {!editing && multi && (
              <label className="map-all">
                <input
                  type="checkbox"
                  checked={allC}
                  onChange={(e) => include(e.target.checked)}
                />
                All C files
              </label>
            )}
            {editing ? (
              <button className="map-export" onClick={() => leave("map")}>
                <Waypoints />
                Code map
              </button>
            ) : (
              <button className="map-export" onClick={() => showEditor(true)}>
                <Blocks />
                Visual editor
              </button>
            )}
          </>
        }
      >
        <div className="code-map">
          {stale && (
            <div className="map-warning" role="alert">
              Source changed. Close and reopen the map to refresh it.
            </div>
          )}
          {editing ? (
            request ? (
              <Analysis key={unit} request={request}>
                {(result) => (
                  <VisualEditor
                    {...result}
                    original={request.source}
                    line={line}
                    cpp={/\.(cpp|cc|cxx|hh|hpp|hxx)$/i.test(doc.name)}
                    indent={indent}
                    busy={busy}
                    onDirty={onDirty}
                    apply={apply}
                    saveCopy={(source) => {
                      const { name, bytes } = sourceDownload(doc, unit, source);
                      download(name, bytes);
                    }}
                  />
                )}
              </Analysis>
            ) : (
              <div className="map-message">
                Add a code or declarations cell to edit it visually.
              </div>
            )
          ) : (
            <Analysis key={String(allC)} request={sources}>
              {(result) => (
                <>
                  {result.warnings.length > 0 && (
                    <div role="status" className="map-warning">
                      <TriangleAlert />
                      {result.warnings.join(" ")}
                    </div>
                  )}
                  {result.symbols.length ? (
                    <Explorer
                      file={doc}
                      graph={result}
                      files={byId}
                      cursor={cursor}
                      jump={jump}
                      edit={edit}
                    />
                  ) : (
                    <div className="map-message">
                      <Waypoints />
                      <b>No symbols to map</b>
                      <span>
                        Add a function, a variable or a code cell, then open the
                        map again.
                      </span>
                      <button
                        className="primary"
                        onClick={() => showEditor(true)}
                      >
                        Start with blocks
                      </button>
                    </div>
                  )}
                </>
              )}
            </Analysis>
          )}
        </div>
      </Modal>
      {pending && (
        <Modal title="Discard visual changes?" close={() => confirm(undefined)}>
          <p>
            Your visual draft has changes. Discarding it leaves the original
            source untouched.
          </p>
          <div className="actions">
            <button data-focus onClick={() => confirm(undefined)}>
              Keep editing
            </button>
            <button className="danger" onClick={() => leave(pending, true)}>
              Discard changes
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
