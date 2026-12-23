import type { Point, Box } from "../codeMap/layout.ts";
import { available, hasCounter, type Draft } from "./edit.ts";
import { emit } from "./emit.ts";
import {
  bodies,
  groups,
  inputs,
  isBody,
  named,
  type Block,
  type Group,
  type Index,
  type Input,
} from "./model.ts";

export type Card = Box & {
  node: Block;
  role: "start" | "step" | "value" | "loose";
  title: string;
  subtitle: string;
  inputs: Input[];
  branches: Group[];
  parameters: Block[];
  output: boolean;
  append?: string;
  more: number;
};
export type End = { card: string; port: string; x: number; y: number };
export type Wire = { from: End; to: End; flow: boolean; via?: Point[] };
export type Board = {
  cards: Map<string, Card>;
  wires: Wire[];
  ports: Map<string, End>;
  first: number;
  total: number;
};
export const head = 38,
  sub = 24,
  row = 30,
  pageSize = 24;
const gap = 46,
  width = 242,
  valueWidth = 190,
  branchesGap = 26;
const spacing = 62;
const names: Record<string, string> = {
  "+": "Add",
  "-": "Subtract",
  "*": "Multiply",
  "/": "Divide",
  "%": "Remainder",
  "==": "Equal",
  "!=": "Not equal",
  "<": "Less than",
  ">": "Greater than",
  "<=": "At most",
  ">=": "At least",
  "&&": "And",
  "||": "Or",
};

export function title(node: Block) {
  switch (node.kind) {
    case "Program":
      return "Program";
    case "Function":
      return named(node) + "()";
    case "Variable":
    case "Array":
    case "Define":
    case "Parameter":
    case "Namespace":
    case "Record":
      return named(node) || node.kind;
    case "Print":
      return named(node, "Function") === "puts" ? "Print text" : "Print";
    case "Result":
    case "Call":
      return named(node, "Function") + "()";
    case "Assign":
      return "Set " + named(node, "Target");
    case "Change":
      return named(node, "Target") + named(node, "Operator");
    case "Operation":
    case "Compare":
    case "Logic":
      return names[named(node, "Operator")] ?? node.kind;
    case "Reference":
      return "Get " + named(node, "Variable");
    case "Lookup":
      return "List item";
    case "For":
      return hasCounter(node) ? "For · " + named(node) : "For loop";
    case "Range":
      return "For each · " + named(node);
    case "Stream":
      return named(node, "Stream");
    case "Do":
      return "Do while";
    default:
      return node.kind;
  }
}

function caption(node: Block) {
  switch (node.kind) {
    case "Variable":
    case "Array":
    case "Function":
    case "Change":
    case "Assign":
    case "Call":
    case "For":
    case "Range":
    case "Record":
    case "Define":
    case "Source":
    case "Comment":
    case "Include":
    case "Expression":
    case "Number":
    case "Text":
      return emit(node)
        .split("\n", 1)[0]
        .replace(/\s*\{$/, "")
        .trim()
        .slice(0, 100);
    case "Reference":
      return "Variable";
    case "Result":
      return "Function result";
    case "List":
      return inputs(node).length + " items";
    case "Unary":
      return named(node, "Operator");
    default:
      return "";
  }
}

export function scopes(index: Index) {
  return [...index.lists.values()].filter(isBody).map((list) => {
    const labels: string[] = [];
    for (let current: Group | undefined = list; current;) {
      const owner: Block = index.owner.get(current.id)!;
      const label =
        owner.kind === "Program"
          ? current.label
          : owner.kind === "Function" || owner.kind === "Namespace"
            ? title(owner)
            : title(owner) +
              " · " +
              current.label +
              (owner.line ? " L" + owner.line : "");
      labels.unshift(label);
      current = index.listOf.get(owner.id);
    }
    return { list, label: labels.join("  /  ") };
  });
}

function card(node: Block, role: Card["role"], scope: Group): Card {
  const start = role === "start";
  const values = start ? [] : inputs(node);
  const parameters = start
    ? (groups(node).find((g) => g.role === "parameters")?.items ?? [])
    : [];
  const branches = start ? [] : bodies(node);
  const append = groups(node).find((p) => p.role === "items")?.id;
  const subtitle = start
    ? node.kind === "Program"
      ? scope.role === "file"
        ? "File scope"
        : "Code cell"
      : scope.label
    : caption(node);
  const count = values.length + parameters.length;
  const more = Math.max(0, count - 8);
  const height =
    head +
    (subtitle ? sub : 0) +
    row *
      (Math.min(8, count) +
        Number(!!more) +
        branches.length +
        Number(!!append)) +
    8;
  return {
    node,
    role,
    title: start ? "Start · " + title(node) : title(node),
    subtitle,
    width: role === "step" || start ? width : valueWidth,
    height,
    x: 0,
    y: 0,
    inputs: values.slice(0, 8),
    branches,
    parameters: parameters.slice(0, 8),
    more,
    append,
    output: start
      ? hasCounter(node)
      : role !== "step" || ["Variable", "Array", "Define"].includes(node.kind),
  };
}

export const inset = (item: Card) => head + (item.subtitle ? sub : 0);
export const portKey = (
  side: "value" | "input" | "before" | "next",
  id: string,
) => side + ":" + id;

// Execution is ordered vertically. Value trees occupy the space to the
// left of their consumer. A name already declared here uses a direct wire.
// The inspector can still reach every item in a long list or deep tree.
export function arrangeBoard(
  draft: Draft,
  index: Index,
  scope: Group,
  page = 0,
): Board {
  const cards = new Map<string, Card>();
  const ports = new Map<string, End>();
  const wires: Wire[] = [];
  const data: { source: string; target: string; above?: number }[] = [];
  const first = page * pageSize;
  const total = scope.items.length;
  const start = index.owner.get(scope.id)!;
  const steps = [start, ...scope.items.slice(first, first + pageSize)];
  const visible = new Set(
    steps
      .filter((s) => ["Variable", "Array", "Define"].includes(s.kind))
      .map((s) => s.id),
  );
  if (hasCounter(start)) visible.add(start.id);
  const root = card(start, "start", scope);
  root.parameters.forEach((s) => visible.add(s.id));
  function layout(item: Card, x: number, top: number, depth: number): number {
    cards.set(item.node.id, item);
    let cursor = top;
    const subtree: Card[] = [];
    for (const { value } of item.inputs) {
      const linked =
        value.kind === "Reference" &&
        available(index, value.id).get(named(value, "Variable"));
      if (linked && visible.has(linked.id)) {
        data.push({ source: linked.id, target: value.id, above: y });
      } else if (depth < 6 && (cards.size < 220 || item.role === "loose")) {
        const child = card(value, "value", scope);
        const before = cards.size;
        cursor +=
          layout(child, x - valueWidth - spacing, cursor, depth + 1) +
          branchesGap;
        subtree.push(...[...cards.values()].slice(before));
        data.push({ source: value.id, target: value.id });
      }
    }
    const children = cursor === top ? 0 : cursor - top - branchesGap;
    const height = Math.max(item.height, children);
    item.x = x;
    item.y = top + (height - item.height) / 2;
    if (children < height)
      for (const child of subtree) child.y += (height - children) / 2;
    return height;
  }

  let y = 0;
  for (const node of steps) {
    y +=
      layout(node === start ? root : card(node, "step", scope), 0, y, 0) + gap;
  }
  let freeY = 0;
  const freeX =
    Math.min(...[...cards.values()].map((n) => n.x)) - valueWidth - spacing;
  for (const entry of draft.loose) {
    if (entry.scope !== scope.id) continue;
    freeY += layout(card(entry.node, "loose", scope), freeX, freeY, 0) + gap;
  }
  for (const item of cards.values()) {
    const id = item.node.id;
    function put(
      side: Parameters<typeof portKey>[0],
      port: string,
      x: number,
      y: number,
    ) {
      const key = portKey(side, port);
      ports.set(key, { card: id, port: key, x, y });
    }
    const step = item.role === "step";
    if (step) put("before", id, item.width / 2, 0);
    if (step || item.role === "start")
      put("next", id, item.width / 2, item.height);
    if (item.output)
      put(
        "value",
        id,
        step || item.role === "start" ? 0 : item.width,
        head / 2,
      );
    if (item.append) put("input", item.append, 0, item.height - 8 - row / 2);
    item.parameters.forEach((v, i) =>
      put("value", v.id, 0, inset(item) + (i + 0.5) * row),
    );
    item.inputs.forEach(({ value }, i) =>
      put("input", value.id, 0, inset(item) + (i + 0.5) * row),
    );
  }
  const lanes = new Map<string, number>();
  const groupsAtHeight = new Map<number, number>();
  function wire(source: string, target: string, flow: boolean, above?: number) {
    const from = ports.get(source),
      to = ports.get(target);
    if (!from || !to) return;
    if (above === undefined) {
      wires.push({ from, to, flow });
      return;
    }
    // A reference may cross several columns of expressions. Run it in the
    // gaps between columns and above the consumer's whole expression tree.
    // A single curved line here would disappear behind unrelated blocks.
    if (!lanes.has(source)) lanes.set(source, lanes.size % 5);
    const lane = lanes.get(source)!;
    const origin = cards.get(from.card)!,
      destination = cards.get(to.card)!;
    const left = origin.x - 42 + lane * 6;
    const via = [{ x: left, y: origin.y + from.y }];
    if (origin.x !== destination.x) {
      const count = groupsAtHeight.get(above) ?? 0;
      groupsAtHeight.set(above, count + 1);
      const y = above - gap + 12 + (count % 5) * 6;
      const x = destination.x - 18 - (count % 5) * 6;
      via.push({ x: left, y }, { x, y });
    }
    via.push({ x: via.at(-1)!.x, y: destination.y + to.y });
    wires.push({ from, to, flow, via });
  }
  for (let i = 1; i < steps.length; i++)
    wire(
      portKey("next", steps[i - 1].id),
      portKey("before", steps[i].id),
      true,
    );
  for (const { source, target, above } of data)
    wire(portKey("value", source), portKey("input", target), false, above);
  return { cards, ports, wires, first, total };
}

export function extent(
  cards: Map<string, Card>,
  positions: Map<string, Point>,
): Box {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const [id, card] of cards) {
    const { x, y } = positions.get(id) ?? card;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + card.width);
    bottom = Math.max(bottom, y + card.height);
  }
  return {
    x: left - 62,
    y: top - 34,
    width: right - left + 106,
    height: bottom - top + 68,
  };
}

export function point(board: Board, positions: Map<string, Point>, end: End) {
  const origin = positions.get(end.card) ?? board.cards.get(end.card)!;
  return { x: origin.x + end.x, y: origin.y + end.y };
}

export function wirePath(
  board: Board,
  positions: Map<string, Point>,
  wire: Wire,
) {
  const { from, to, flow, via } = wire;
  const a = point(board, positions, from),
    b = point(board, positions, to);
  if (!via || positions.has(from.card) || positions.has(to.card))
    return curve(a, b, flow, from.x === 0);
  let d = "M " + a.x + " " + a.y;
  for (let i = 0; i < via.length; i++) {
    const bend = via[i];
    const round = (next: Point) => {
      const dx = next.x - bend.x,
        dy = next.y - bend.y;
      const amount = Math.min(0.5, 10 / Math.hypot(dx, dy));
      return [bend.x + dx * amount, bend.y + dy * amount].join(" ");
    };
    d +=
      " L " +
      round(via[i - 1] ?? a) +
      " Q " +
      bend.x +
      " " +
      bend.y +
      " " +
      round(via[i + 1] ?? b);
  }
  return d + " L " + b.x + " " + b.y;
}

export function curve(from: Point, to: Point, flow: boolean, left = false) {
  const start = "M " + from.x + " " + from.y + " C ";
  if (flow) {
    const reach = Math.max(25, Math.abs(to.y - from.y) / 2);
    return (
      start + [from.x, from.y + reach, to.x, to.y - reach, to.x, to.y].join(" ")
    );
  }
  const reach = left
    ? Math.min(118, Math.max(58, Math.abs(to.y - from.y) * 0.45))
    : Math.max(34, Math.abs(to.x - from.x) * 0.5);
  return (
    start +
    [
      from.x + (left ? -reach : reach),
      from.y,
      to.x - reach,
      to.y,
      to.x,
      to.y,
    ].join(" ")
  );
}
