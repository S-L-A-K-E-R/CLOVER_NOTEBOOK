import type { DragEvent } from "react";
import {
  ArrowDown,
  Braces,
  CodeXml,
  CornerDownRight,
  Focus,
  GitBranch,
  List,
  Maximize,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Variable,
} from "lucide-react";
import {
  curve,
  head,
  point,
  portKey,
  row,
  sub,
  type Board,
  type Card,
} from "../../visual/board";
import { emit } from "../../visual/emit";
import { isValue, named, type Block, type Group } from "../../visual/model";
import type { Choice } from "../../visual/actions";
import { rem } from "../scale";
import { IconButton } from "../common";
import { useBoard } from "./useBoard";
import { dropType } from "./Palette";

type Props = {
  board: Board;
  scope: Group;
  selected: string;
  pending?: string;
  select: (id: string) => void;
  open: (group: Group) => void;
  port: (key: string) => void;
  connect: (a: string, b: string) => void;
  drop: (choice: Choice, socket?: string, at?: number) => void;
};

function badge(node: Block) {
  switch (node.kind) {
    case "Variable":
    case "Parameter":
    case "Reference":
      return <Variable />;
    case "Program":
    case "Function":
    case "Namespace":
      return <Braces />;
    case "List":
    case "Array":
      return <List />;
    case "Print":
    case "Read":
      return <Printer />;
    case "If":
    case "While":
    case "For":
    case "Switch":
    case "Do":
    case "Choose":
      return <GitBranch />;
    case "Return":
    case "Break":
    case "Continue":
      return <CornerDownRight />;
    default:
      return <CodeXml />;
  }
}

function tone(item: Card) {
  if (item.role === "start") return "accent";
  if (item.branches.length) return "keyword";
  if (item.node.kind === "Text" || item.node.kind === "Comment")
    return "string";
  if (item.node.kind === "Number" || item.node.kind === "Operation")
    return "number";
  if (item.node.kind === "Source" || item.node.kind === "Expression")
    return "muted";
  if (isValue(item.node) || item.output) return "type";
  return "fn";
}

function Node({
  item,
  position,
  board,
  selected,
  pending,
  port,
  select,
  open,
}: Pick<
  Props,
  "board" | "selected" | "pending" | "port" | "select" | "open"
> & {
  item: Card;
  position: { x: number; y: number };
}) {
  const node = item.node;
  const step = item.role === "step",
    start = item.role === "start";
  function socket(
    side: Parameters<typeof portKey>[0],
    id: string,
    label: string,
  ) {
    const key = portKey(side, id);
    const anchor = board.ports.get(key)!;
    return (
      <button
        className="visual-port"
        data-port={key}
        data-kind={side}
        aria-label={label}
        title={label}
        aria-pressed={key === pending}
        onClick={() => port(key)}
        style={{ left: rem(anchor.x), top: rem(anchor.y) }}
      >
        {(side === "next" || side === "before") && <ArrowDown />}
      </button>
    );
  }
  return (
    <div
      data-node={node.id}
      data-role={item.role}
      data-selected={selected === node.id}
      className="visual-node"
      style={
        {
          left: rem(position.x),
          top: rem(position.y),
          height: rem(item.height),
          width: rem(item.width),
          "--tone": "var(--" + tone(item) + ")",
        } as React.CSSProperties
      }
    >
      <button
        className="visual-title"
        data-grip={node.id}
        aria-label={"Inspect " + item.title}
        title={item.title}
        style={{ height: rem(head) }}
        onClick={() => select(node.id)}
      >
        {badge(node)}
        <b>{item.title}</b>
        {item.role === "loose" ? (
          <small>Free</small>
        ) : step && item.title !== node.kind ? (
          <small>{node.kind}</small>
        ) : null}
      </button>
      {item.subtitle && (
        <button
          className="visual-caption"
          style={{ height: rem(sub) }}
          title={item.subtitle}
          onClick={() => select(node.id)}
          tabIndex={-1}
        >
          <code>{item.subtitle}</code>
        </button>
      )}
      {item.parameters.map((param, i) => (
        <button
          key={param.id}
          className="visual-slot"
          style={{ height: rem(row) }}
          onClick={() => select(param.id)}
        >
          <span>Parameter {i + 1}</span>
          <code>{named(param)}</code>
        </button>
      ))}
      {item.inputs.map(({ label, value }) => (
        <button
          key={value.id}
          className="visual-slot"
          data-input={value.id}
          style={{ height: rem(row) }}
          onClick={() => select(value.id)}
          aria-label={"Inspect " + label + " of " + item.title}
          title={emit(value)}
        >
          <span>{label}</span>
          <code>{emit(value).slice(0, 100)}</code>
        </button>
      ))}
      {item.more > 0 && (
        <button style={{ height: rem(row) }} onClick={() => select(node.id)}>
          + {item.more} more
        </button>
      )}
      {item.branches.map((part) => (
        <button
          key={part.id}
          className="visual-branch"
          style={{ height: rem(row) }}
          onClick={() => open(part)}
          aria-label={"Open " + part.label + " of " + item.title}
        >
          <CornerDownRight />
          {part.label}
          <span>{part.items.length}</span>
        </button>
      ))}
      {step && socket("before", node.id, "Before " + item.title)}
      {(start || step) && socket("next", node.id, "Next after " + item.title)}
      {item.output && socket("value", node.id, "Output of " + item.title)}
      {item.parameters.map((param) => (
        <span key={param.id}>
          {socket("value", param.id, "Output of " + named(param))}
        </span>
      ))}
      {item.inputs.map(({ value, label }) => (
        <span key={value.id}>
          {socket("input", value.id, "Connect " + label + " of " + item.title)}
        </span>
      ))}
    </div>
  );
}

export function BoardView(props: Props) {
  const { board, scope, selected, pending, connect, drop } = props;
  const {
    ref,
    events,
    view,
    positions,
    dragging,
    zoomTo,
    reset,
    fit,
    centerSelection,
  } = useBoard(board, selected, connect);
  const zoom = view.zoom;
  const grid = rem(Math.max(8, 22 * zoom));
  const transform = `translate(${rem(view.x)}, ${rem(view.y)}) scale(${zoom})`;
  function accept(event: DragEvent) {
    if (event.dataTransfer.types.includes(dropType)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  }
  function dropped(event: DragEvent) {
    const payload = event.dataTransfer.getData(dropType);
    if (!payload) return;
    event.preventDefault();
    let choice: Choice;
    try {
      choice = JSON.parse(payload);
    } catch {
      return;
    }
    if (!choice || typeof choice.tool !== "string") return;
    const target = event.target as Element;
    const port = target.closest<HTMLElement>("[data-port]")?.dataset.port;
    const input = port?.startsWith("input:")
      ? port.slice(6)
      : target.closest<HTMLElement>("[data-input]")?.dataset.input;
    const key = target.closest<HTMLElement>("[data-node]")?.dataset.node;
    const card = key && board.cards.get(key);
    const replaced = card && card.role === "value" ? card.node.id : undefined;
    const step = key ? scope.items.findIndex((n) => n.id === key) : -1;
    const offset = port?.startsWith("before:") ? 0 : 1;
    drop(choice, input ?? replaced, step >= 0 ? step + offset : undefined);
  }

  return (
    <section className="visual-work" aria-label="Programming board">
      <div
        className="visual-stage"
        ref={ref}
        {...events}
        data-wiring={dragging?.port ?? pending}
        onDragOver={accept}
        onDrop={dropped}
        style={{
          backgroundSize: grid + " " + grid,
          backgroundPosition: rem(view.x) + " " + rem(view.y),
        }}
      >
        <div className="visual-world" style={{ transform }}>
          <svg
            width={rem(100)}
            height={rem(100)}
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            {board.wires.map(({ from, to, flow }) => (
              <path
                key={to.port}
                data-flow={flow}
                data-active={selected === from.card || selected === to.card}
                d={curve(
                  point(board, positions, from),
                  point(board, positions, to),
                  flow,
                  from.x === 0,
                )}
              />
            ))}
            {dragging && (
              <path
                className="visual-drag"
                data-flow={/^(next|before):/.test(dragging.port)}
                d={curve(
                  dragging.from,
                  dragging.to,
                  /^(next|before):/.test(dragging.port),
                )}
              />
            )}
          </svg>
          {[...board.cards].map(([id, item]) => (
            <Node
              key={id}
              {...props}
              item={item}
              position={positions.get(id) ?? item}
            />
          ))}
        </div>
      </div>
      <div className="map-controls">
        <IconButton
          label="Zoom out"
          textLabel="−"
          onClick={() => zoomTo(zoom / 1.2)}
        >
          <Minus />
        </IconButton>
        <button aria-label="Reset zoom" onClick={() => zoomTo(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <IconButton
          label="Zoom in"
          textLabel="+"
          onClick={() => zoomTo(zoom * 1.2)}
        >
          <Plus />
        </IconButton>
        <IconButton label="Fit board" textLabel="Fit" onClick={fit}>
          <Maximize />
        </IconButton>
        <IconButton
          label="Center block"
          textLabel="Center"
          disabled={!board.cards.has(selected)}
          onClick={centerSelection}
        >
          <Focus />
        </IconButton>
        <IconButton label="Reset layout" textLabel="Reset" onClick={reset}>
          <RotateCcw />
        </IconButton>
        <span className="fill" />
        <span className="visual-key">Order</span>
        <span className="visual-key data">Value</span>
      </div>
    </section>
  );
}
