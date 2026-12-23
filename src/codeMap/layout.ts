import { isCall, type CodeGraph, type MapSymbol } from "./model.ts";

export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };
export type Card = Box & {
  symbol: MapSymbol;
  variables: MapSymbol[];
};
export type Edge = { from: number; to: number; call: boolean; count: number };
export type Diagram = { cards: Map<number, Card>; edges: Edge[] };
export const header = 68,
  row = 26,
  maxRows = 14;
const width = 264,
  columnGap = 86,
  rowGap = 56;
export const cardId = (symbol: MapSymbol) => symbol.owner ?? symbol.id;

export function output(symbol: MapSymbol) {
  const exits = symbol.steps?.filter((s) => s.kind === "Return") ?? [];
  if (exits.length > 1) return exits.length + " return statements";
  return exits[0]?.site.text.replace(/^return\s*/, "").replace(/;$/, "");
}

export function entry(graph: CodeGraph) {
  return (
    graph.symbols.find((s) => s.kind === "Function" && s.name === "main") ??
    graph.symbols.find((s) => s.kind === "Cell") ??
    graph.symbols.find((s) => s.kind === "Function") ??
    graph.symbols[0]
  );
}

// Keep locals with their owner. A reference across cells becomes a link
// between the cells, while a function calling itself keeps its loop.
export function diagram(graph: CodeGraph): Diagram {
  const cards = new Map<number, Card>();
  for (const symbol of graph.symbols) {
    if (symbol.owner !== undefined) {
      cards.get(symbol.owner)!.variables.push(symbol);
    } else {
      cards.set(symbol.id, {
        symbol,
        variables: [],
        x: 0,
        y: 0,
        width,
        height: header,
      });
    }
  }
  return connect(graph, cards);
}

function connect(
  graph: CodeGraph,
  cards: Map<number, Card>,
  focus?: number,
): Diagram {
  const edges = new Map<string, Edge>();
  for (const ref of graph.references) {
    const owner = cardId(graph.symbols[ref.to]);
    const from = ref.from,
      to = cards.has(ref.to) ? ref.to : owner;
    if (!cards.has(from) || !cards.has(to)) continue;
    if (
      focus !== undefined &&
      from !== focus &&
      owner !== focus &&
      from !== owner
    )
      continue;
    const call = isCall(ref);
    if (from === to && (!call || ref.to !== from)) continue;
    const key = [from, to, call].join(":");
    const edge = edges.get(key) ?? { from, to, call, count: 0 };
    edge.count++;
    edges.set(key, edge);
  }
  return { cards, edges: [...edges.values()] };
}

// Dragging a row pins a second view of that binding to the canvas. Its uses
// now end at the pin, including uses from other cells. The source and the
// automatic layout remain untouched, so dropping it back is reversible.
export function withPins(
  graph: CodeGraph,
  layout: Diagram,
  pins: Set<number>,
  focus?: number,
) {
  if (!pins.size) return layout;
  const cards = new Map(layout.cards);
  for (const id of pins) {
    const symbol = graph.symbols[id];
    if (symbol.owner === undefined || !cards.has(symbol.owner)) continue;
    cards.set(id, {
      symbol,
      variables: [],
      width,
      height: header + row + 10,
      x: 0,
      y: 0,
    });
  }
  const result = connect(graph, cards, focus);
  return { ...result, edges: result.edges.slice(0, maxEdges) };
}

// Pointer moves only translate boxes. Resolving links again on each move
// would make dragging a single pin cost as much as indexing the whole file.
export function place(layout: Diagram, positions: Map<number, Point>) {
  if (!positions.size) return layout;
  const cards = new Map(layout.cards);
  for (const [id, point] of positions) {
    const card = cards.get(id);
    if (card) cards.set(id, { ...card, ...point });
  }
  return { ...layout, cards };
}

export function freePosition(diagram: Diagram, owner: number) {
  const card = diagram.cards.get(owner)!;
  const x = card.x + width + columnGap;
  let y = card.y;
  const others = [...diagram.cards.values()].sort((a, b) => a.y - b.y);
  for (const other of others) {
    if (other.x + width <= x || other.x >= x + width) continue;
    if (other.y + other.height > y && other.y < y + header + row + 10)
      y = other.y + other.height + rowGap;
  }
  return { x, y };
}

// Bound the SVG work even when a project has thousands of functions.
// The symbol search and inspector always see the full index.
export const maxCards = 180,
  maxEdges = 600;
export function neighborhood(all: Diagram, id: number): Diagram {
  const edges = all.edges
    .filter((e) => e.from === id || e.to === id)
    .slice(0, maxEdges);
  const cards = new Map([[id, all.cards.get(id)!]]);
  for (const edge of edges) {
    if (cards.size >= maxCards) break;
    const other = edge.from === id ? edge.to : edge.from;
    cards.set(other, all.cards.get(other)!);
  }
  return {
    cards,
    edges: edges.filter((e) => cards.has(e.from) && cards.has(e.to)),
  };
}

// Reverse postorder puts callers before their callees. Ignore back edges
// when assigning columns so recursion cannot keep shifting the graph right.
export function arrange(
  { cards, edges }: Diagram,
  start: number,
  variables: boolean,
): Diagram {
  const next = new Map<number, number[]>();
  const incoming = new Set<number>();
  for (const { from, to } of edges) {
    if (from === to) continue;
    const list = next.get(from) ?? [];
    list.push(to);
    next.set(from, list);
    incoming.add(to);
  }
  const seen = new Set<number>(),
    order: number[] = [];
  function visit(id: number) {
    if (seen.has(id) || !cards.has(id)) return;
    seen.add(id);
    for (const to of next.get(id) ?? []) visit(to);
    order.push(id);
  }
  visit(start);
  for (const id of cards.keys()) if (!incoming.has(id)) visit(id);
  for (const id of cards.keys()) visit(id);
  const ranks = new Map<number, number>();
  const done = new Set<number>();
  for (const id of order.reverse()) {
    done.add(id);
    const rank = ranks.get(id) ?? 0;
    for (const to of next.get(id) ?? [])
      if (!done.has(to)) ranks.set(to, Math.max(ranks.get(to) ?? 0, rank + 1));
  }

  const columns: Card[][] = [];
  // A file of independent declarations has no call hierarchy. Give it a
  // compact grid instead of shrinking one tall column to fit the window.
  const grid = edges.length === 0 ? Math.ceil(Math.sqrt(cards.size * 0.65)) : 0;
  let index = 0;
  for (const id of seen) {
    const card = cards.get(id)!;
    const count = variables ? card.variables.length : 0;
    const rows =
      Math.min(maxRows, count) +
      Number(count > maxRows) +
      Number(variables && !!output(card.symbol));
    const detail = ["Macro", "Global", "Field", "Prototype"].includes(
      card.symbol.kind,
    );
    const height = header + (rows ? rows * row + 12 : detail ? row + 10 : 0);
    const column = grid ? index++ % grid : (ranks.get(id) ?? 0);
    (columns[column] ??= []).push({ ...card, height });
  }
  const placed = new Map<number, Card>();
  for (const [i, column] of columns.entries()) {
    let y =
      -(column.reduce((sum, c) => sum + c.height + rowGap, 0) - rowGap) / 2;
    for (const card of column) {
      card.x = i * (width + columnGap);
      card.y = y;
      placed.set(card.symbol.id, card);
      y += card.height + rowGap;
    }
  }
  return { cards: placed, edges };
}

export function bounds(cards: Map<number, Card>): Box {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const { x, y, width, height } of cards.values()) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  }
  return {
    x: left - 48,
    y: top - 52,
    width: right - left + 96,
    height: bottom - top + 104,
  };
}

export function center(box: Box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Separate the endpoints on both sides of a block in vertical order. This
// makes two callers of the same function individually traceable.
function ports({ cards, edges }: Diagram, side: "from" | "to") {
  const opposite = side === "from" ? "to" : "from";
  const groups = new Map<number, Edge[]>();
  for (const edge of edges) {
    if (edge.from === edge.to) continue;
    const group = groups.get(edge[side]) ?? [];
    group.push(edge);
    groups.set(edge[side], group);
  }
  const positions = new Map<Edge, number>();
  for (const [id, group] of groups) {
    const card = cards.get(id)!;
    group.sort((a, b) => cards.get(a[opposite])!.y - cards.get(b[opposite])!.y);
    const gap = Math.min(14, (card.height - 28) / group.length);
    group.forEach((edge, i) =>
      positions.set(edge, center(card).y + (i - (group.length - 1) / 2) * gap),
    );
  }
  return positions;
}

// Route long connections outside intervening blocks and draw recursive calls
// above their own block. The exported SVG uses exactly these paths.
export function routes(diagram: Diagram) {
  const { cards, edges } = diagram;
  const frame = bounds(cards);
  const starts = ports(diagram, "from"),
    ends = ports(diagram, "to");
  return edges.map((edge) => {
    const from = cards.get(edge.from)!,
      to = cards.get(edge.to)!;
    const x = from.x + from.width,
      endX = to.x;
    if (from === to) {
      const top = from.y - 32;
      return {
        edge,
        path: `M ${x} ${from.y + 21} q 28 0 28 -22 V ${top + 14} q 0 -14 -14 -14 h -58 q -12 0 -12 12 v 17`,
        badge: { x: x - 15, y: top },
      };
    }
    const y = starts.get(edge)!,
      endY = ends.get(edge)!;
    const distance = endX - x;
    if (distance > 20 && distance <= columnGap * 2) {
      const middle = x + distance / 2;
      return {
        edge,
        path: `M ${x} ${y} C ${middle} ${y} ${middle} ${endY} ${endX - 4} ${endY}`,
        badge: { x: middle, y: (y + endY) / 2 },
      };
    }
    if (distance <= 20 && to.x + to.width > from.x - 20) {
      const right = Math.max(x, to.x + to.width) + 44;
      return {
        edge,
        path: `M ${x} ${y} C ${right} ${y} ${right} ${endY} ${to.x + to.width + 4} ${endY}`,
      };
    }
    const lane =
      y + endY < 2 * center(frame).y
        ? frame.y + 20
        : frame.y + frame.height - 20;
    const direction = lane > y ? 1 : -1;
    const turn = 14 * Math.sign(distance);
    const path = [
      `M ${x} ${y} q 26 0 26 ${direction * 24} V ${lane - direction * 12}`,
      `Q ${x + 26} ${lane} ${x + 26 + turn} ${lane} H ${endX - 26 - turn}`,
      `Q ${endX - 26} ${lane} ${endX - 26} ${lane - direction * 12}`,
      `V ${endY + direction * 22} q 0 ${-direction * 22} 22 ${-direction * 22}`,
    ].join(" ");
    return { edge, path, badge: { x: (x + endX) / 2, y: lane } };
  });
}
