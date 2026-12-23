import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, TriangleAlert, Waypoints } from "lucide-react";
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
import { basename } from "../../paths";
import { sameSource } from "../../workspace";
import { FileIcon, Modal } from "../common";
import type { Location } from "../Sidebar";
import { Canvas } from "./Canvas";
import { Details } from "./Details";
import "./map.css";

type Cursor = { unit: string; offset?: number };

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
  jump,
}: {
  graph: CodeGraph;
  file: Doc;
  files: Map<string, Doc>;
  cursor: Cursor;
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

function Analysis({
  file,
  files,
  project,
  cursor,
  jump,
}: {
  file: Doc;
  files: Doc[];
  project: boolean;
  cursor: Cursor;
  jump: (site: Site) => void;
}) {
  const [result, receive] = useState<CodeGraph | { error: string }>();
  const byId = useMemo(() => new Map(files.map((f) => [f.id, f])), [files]);
  useEffect(() => {
    let worker: Worker | undefined;
    const timer = window.setTimeout(() => {
      stop();
      receive({
        error:
          "The map took too long to analyze. Try fewer files or a smaller document.",
      });
    }, 20000);
    function stop() {
      window.clearTimeout(timer);
      worker?.terminate();
    }
    function failed() {
      stop();
      receive({
        error: "Could not load code analysis. Close the map and try again.",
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
      worker.postMessage(mapSources(file, files, project));
    } catch {
      failed();
    }
    return stop;
  }, [file, files, project]);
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
  return (
    <>
      {result.warnings.length > 0 && (
        <div role="status" className="map-warning">
          <TriangleAlert />
          {result.warnings.join(" ")}
        </div>
      )}
      {result.symbols.length ? (
        <Explorer
          file={file}
          graph={result}
          files={byId}
          cursor={cursor}
          jump={jump}
        />
      ) : (
        <div className="map-message">
          <Waypoints />
          <b>No symbols to map</b>
          <span>
            Add a function, a variable or a code cell, then open the map again.
          </span>
        </div>
      )}
    </>
  );
}

export function CodeMap({
  file,
  files,
  project,
  cursor,
  open,
  close,
}: {
  file: Doc;
  files: Doc[];
  project: boolean;
  cursor: Cursor;
  open: (where: Location) => void;
  close: () => void;
}) {
  // A run can still produce new notebook outputs while this dialog is open.
  // Analyze once, then navigate using the current file only if it still matches.
  const [snapshot] = useState({ file, files });
  const multi =
    !snapshot.file.cells &&
    /\.[ch]$/.test(snapshot.file.name) &&
    snapshot.files.some(
      (f) => f.id !== snapshot.file.id && f.name.endsWith(".c"),
    );
  const [allC, include] = useState(multi && project);
  const [stale, markStale] = useState(false);
  function jump({ file: id, cell, line, col, len }: Site) {
    const doc = files.find((f) => f.id === id);
    const original = snapshot.files.find((f) => f.id === id);
    if (!doc || !original || !sameSource(original, doc)) return markStale(true);
    close();
    open({ doc, cell, line, col, len });
  }
  return (
    <Modal
      title="Code map"
      close={close}
      wide
      tools={
        <>
          <div className="map-file">
            <FileIcon name={snapshot.file.name} />
            <span>{snapshot.file.name}</span>
          </div>
          {multi && (
            <label className="map-all">
              <input
                type="checkbox"
                checked={allC}
                onChange={(e) => include(e.target.checked)}
              />
              All C files
            </label>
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
        <Analysis
          key={String(allC)}
          file={snapshot.file}
          files={snapshot.files}
          project={allC}
          cursor={cursor}
          jump={jump}
        />
      </div>
    </Modal>
  );
}
