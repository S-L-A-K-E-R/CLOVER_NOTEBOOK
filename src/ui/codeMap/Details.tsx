import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Blocks,
  ChevronRight,
  Pin,
  PinOff,
  Search,
} from "lucide-react";
import { rem } from "../scale";
import { cardId, type Diagram } from "../../codeMap/layout";
import {
  isCall,
  type CodeGraph,
  type MapSymbol,
  type Reference,
  type Site,
} from "../../codeMap/model";
import type { Doc } from "../../model";
import { librarySignature } from "../../editor/signatures";
import { caption, ink } from "./Drawing";

type Actions = { select: (id: number) => void; jump: (site: Site) => void };

function label(site: Site, files: Map<string, Doc>) {
  const file = files.get(site.file)!;
  const unit =
    site.cell && file.cells
      ? "Cell " + (file.cells.findIndex((c) => c.id === site.cell) + 1)
      : file.name;
  return unit + " · L" + site.line;
}

function Symbols({
  items,
  graph,
  select,
  files,
}: Pick<Actions, "select"> & {
  items: MapSymbol[];
  graph: CodeGraph;
  files: Map<string, Doc>;
}) {
  const [limit, show] = useState(40);
  return (
    <div className="map-symbols">
      {items.slice(0, limit).map((s) => (
        <button key={s.id} onClick={() => select(s.id)} title={s.declaration}>
          <span>
            <code>{s.name}</code>
            <small>
              <span style={{ color: "var(--" + ink[s.kind] + ")" }}>
                {s.kind}
              </span>
              {s.owner !== undefined && " · " + graph.symbols[s.owner].name}
              {s.site && " · " + label(s.site, files)}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {items.length > limit && (
        <button className="link" onClick={() => show(limit + 40)}>
          Show more
        </button>
      )}
    </div>
  );
}

function Sites({
  title,
  items,
  graph,
  files,
  select,
  jump,
  incoming = false,
  parameter,
}: Actions & {
  title: string;
  items: Reference[];
  graph: CodeGraph;
  files: Map<string, Doc>;
  incoming?: boolean;
  parameter?: number;
}) {
  const [limit, show] = useState(25);
  if (!items.length) return null;
  return (
    <section>
      <h4>
        {title} <span>{items.length}</span>
      </h4>
      {items
        .slice(0, limit)
        .map(({ from, to, kind, site, context, inputs }, i) => {
          const other = graph.symbols[incoming ? from : to];
          const description = label(site, files);
          return (
            <div className="map-site" key={i}>
              <button
                onClick={() => select(other.id)}
                aria-label={"Inspect " + other.name}
              >
                <code style={{ color: "var(--" + ink[other.kind] + ")" }}>
                  {other.name}
                </code>
                {from === to && <small>Recursive</small>}
                {kind !== "Call" && <small>{kind}</small>}
                <ChevronRight />
              </button>
              <button
                onClick={() => jump(site)}
                title={"Open " + description}
                aria-label={
                  "Open " +
                  graph.symbols[to].name +
                  " at " +
                  description +
                  " · column " +
                  site.col
                }
              >
                {context && <span>{context}</span>}
                {inputs
                  ?.filter(
                    (input) =>
                      parameter === undefined || input.parameter === parameter,
                  )
                  .map((input) => (
                    <code className="map-input" key={input.parameter}>
                      {graph.symbols[input.parameter].name} ← {input.expression}
                    </code>
                  ))}
                <code>{site.text}</code>
                <small>
                  {description} <ArrowUpRight />
                </small>
              </button>
            </div>
          );
        })}
      {items.length > limit && (
        <button className="link" onClick={() => show(limit + 25)}>
          Show more
        </button>
      )}
    </section>
  );
}

export function Details({
  selected,
  graph,
  all,
  files,
  select,
  jump,
  pinned,
  togglePin,
  edit,
}: Actions & {
  selected: MapSymbol;
  graph: CodeGraph;
  all: Diagram;
  files: Map<string, Doc>;
  pinned: boolean;
  togglePin: () => void;
  edit?: () => void;
}) {
  const [query, search] = useState("");
  const term = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      term
        ? graph.symbols.filter((s) => s.name.toLowerCase().includes(term))
        : [],
    [term, graph],
  );
  const variables = all.cards.get(selected.id)?.variables ?? [];
  const { incoming, outgoing, otherUses, supplied } = useMemo(() => {
    const incoming = graph.references.filter((r) => r.to === selected.id);
    const outgoing = graph.references.filter((r) => r.from === selected.id);
    const otherUses = outgoing.filter(
      (r) => !isCall(r) && cardId(graph.symbols[r.to]) !== selected.id,
    );
    const supplied =
      selected.kind === "Parameter"
        ? graph.references.filter(
            (r) =>
              r.to === selected.owner &&
              r.inputs?.some((input) => input.parameter === selected.id),
          )
        : [];
    return { incoming, outgoing, otherUses, supplied };
  }, [graph, selected]);
  function choose(id: number) {
    search("");
    select(id);
  }
  const props = { graph, files, select: choose, jump };
  const { name, kind, declaration, site, owner, steps } = selected;
  const library = kind === "External" ? librarySignature(name) : undefined;
  const [showSteps, setSteps] = useState(false);
  const [stepCount, increase] = useState(50);
  return (
    <aside className="map-details" aria-label="Symbol details">
      <label className="map-search">
        <Search />
        <input
          type="search"
          aria-label="Find a symbol"
          placeholder="Find a function or variable…"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches.length) choose(matches[0].id);
            if (e.key === "Escape" && query) {
              e.preventDefault();
              search("");
            }
          }}
        />
      </label>
      {term ? (
        <div className="map-scroll" key={term}>
          <h4 role="status">
            {matches.length ? "Results" : "No symbols found"}{" "}
            <span>{matches.length || ""}</span>
          </h4>
          <Symbols {...props} items={matches} />
        </div>
      ) : (
        <div className="map-scroll" key={selected.id}>
          <div className="map-definition">
            <small style={{ color: "var(--" + ink[kind] + ")" }}>
              {caption(selected)}
            </small>
            <h3 aria-live="polite">{name}</h3>
            {library && <small>Matching library signature</small>}
            {kind !== "Cell" && <code>{library ?? declaration}</code>}
            {selected.documentation && (
              <p className="map-doc">{selected.documentation}</p>
            )}
            {owner !== undefined && (
              <button onClick={() => choose(owner)}>
                In <code>{graph.symbols[owner].name}</code> <ChevronRight />
              </button>
            )}
            {owner !== undefined && (
              <button onClick={togglePin}>
                {pinned ? <PinOff /> : <Pin />}
                {pinned ? "Unpin from map" : "Pin to map"}
              </button>
            )}
            {site && (
              <button
                className="link"
                onClick={() => jump(site)}
                title="Open in editor"
              >
                {label(site, files)} <ArrowUpRight />
              </button>
            )}
            {edit && (
              <button className="link" onClick={edit}>
                <Blocks />
                Edit visually
              </button>
            )}
          </div>
          {steps && steps.length > 0 && (
            <div className="map-switch">
              <button aria-pressed={!showSteps} onClick={() => setSteps(false)}>
                Connections
              </button>
              <button aria-pressed={showSteps} onClick={() => setSteps(true)}>
                Steps ({steps.length})
              </button>
            </div>
          )}
          {showSteps && steps ? (
            <section className="map-steps">
              <h4>Source order</h4>
              {steps.slice(0, stepCount).map(({ site, depth, kind }, i) => (
                <div
                  key={i}
                  style={{ paddingLeft: rem(Math.min(depth, 8) * 12) }}
                >
                  <button
                    title={"Open " + label(site, files)}
                    onClick={() => jump(site)}
                  >
                    <span>
                      <b>{kind}</b> L{site.line} <ArrowUpRight />
                    </span>
                    <code>{site.text}</code>
                  </button>
                </div>
              ))}
              {stepCount < steps.length && (
                <button
                  className="link"
                  onClick={() => increase(stepCount + 50)}
                >
                  Show more steps
                </button>
              )}
            </section>
          ) : (
            <>
              <Sites
                {...props}
                title="Supplied by"
                incoming
                items={supplied}
                parameter={selected.id}
              />
              <Sites
                {...props}
                title="Called by"
                incoming
                items={incoming.filter(isCall)}
              />
              <Sites {...props} title="Calls" items={outgoing.filter(isCall)} />
              <Sites
                {...props}
                title="Used by"
                incoming
                items={incoming.filter((r) => !isCall(r))}
              />
              <Sites {...props} title="Uses" items={otherUses} />
              {variables.length > 0 && (
                <section>
                  <h4>
                    Variables <span>{variables.length}</span>
                  </h4>
                  <Symbols {...props} items={variables} />
                </section>
              )}
              {!incoming.length &&
                !outgoing.length &&
                !variables.length &&
                !supplied.length && (
                  <p className="muted">No references in this map.</p>
                )}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
