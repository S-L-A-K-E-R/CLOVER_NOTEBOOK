import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Blocks,
  Braces,
  ChevronLeft,
  ChevronRight,
  Redo2,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
  X,
} from "lucide-react";
import {
  location,
  placeBlock,
  start,
  wire,
  type Choice,
  type Frame,
} from "../../visual/actions";
import { arrangeBoard, pageSize, scopes } from "../../visual/board";
import { problem } from "../../visual/document";
import { indexDraft } from "../../visual/edit";
import { emit } from "../../visual/emit";
import { bodies, type Block, type Group } from "../../visual/model";
import { IconButton } from "../common";
import { BoardView } from "./Board";
import type { BoardMemory } from "./useBoard";
import { Inspector } from "./Inspector";
import { Palette } from "./Palette";
import { Review } from "./Review";
import "./visual.css";

type Props = {
  original: string;
  program: Block;
  incomplete: boolean;
  cpp: boolean;
  indent: number;
  line?: number;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  apply: (source: string) => void;
  saveCopy: (source: string) => void;
};

function guidance(port?: string) {
  switch (port?.split(":")[0]) {
    case "input":
      return "Choose a value from Blocks or connect an output.";
    case "value":
      return "Choose an input for this value.";
    case "next":
      return "Choose the top arrow of the step to run next.";
    case "before":
      return "Choose the bottom arrow of the preceding step.";
    default:
      return "Drag titles to arrange · Connect dots for values and arrows for order";
  }
}

export function VisualEditor({
  original,
  program,
  incomplete,
  cpp,
  indent,
  line,
  busy,
  onDirty,
  apply,
  saveCopy,
}: Props) {
  const [frame, setFrame] = useState(() => start(program, line));
  const [pending, choosePort] = useState<string>();
  const [message, tell] = useState("");
  const [layouts] = useState<BoardMemory>(() => new Map());
  const [review, showReview] = useState(false);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  useLayoutEffect(() => {
    if (!review && returnFocus.current) reviewButton.current?.focus();
    returnFocus.current = review;
  }, [review]);
  const [panel, setPanel] = useState<"blocks" | "properties" | "none">(
    "blocks",
  );
  const history = useRef<{ past: Frame[]; future: Frame[]; typing?: string }>({
    past: [],
    future: [],
  });
  const { draft, page } = frame;
  const index = useMemo(() => indexDraft(draft), [draft]);
  const scope = index.lists.get(frame.scope)!;
  const startNode = index.owner.get(scope.id)!;
  const selected = index.nodes.get(frame.selected) ?? startNode;
  const options = useMemo(() => scopes(index), [index]);
  const board = useMemo(
    () => arrangeBoard(draft, index, scope, page),
    [draft, index, scope, page],
  );
  const source = useMemo(
    () => emit(draft.program, indent),
    [draft.program, indent],
  );
  const dirty = source !== original || draft.loose.length > 0;
  const issue = useMemo(() => problem(draft), [draft]);
  useLayoutEffect(() => onDirty(dirty), [dirty, onDirty]);

  function blur() {
    history.current.typing = undefined;
  }
  function show(next: Frame) {
    choosePort(undefined);
    tell("");
    setFrame(next);
  }
  function edit(action: (base: Frame) => Frame, typing?: string) {
    try {
      const log = history.current;
      // Recompute the same field from its pre-edit bindings. An intermediate
      // name typed on the way to a longer one may shadow an unrelated name.
      const base = typing && typing === log.typing ? log.past.at(-1)! : frame;
      const next = action(base);
      if (next.draft === draft) return;
      const check = indexDraft(next.draft);
      if (
        check.nodes.size > 24000 ||
        emit(next.draft.program, indent).length > 2 * 1024 * 1024
      )
        throw Error(
          "This change exceeds the visual editor limit. Split the program into smaller files.",
        );
      if (!typing || typing !== log.typing)
        log.past = [...log.past.slice(-79), frame];
      log.typing = typing;
      log.future = [];
      show(next);
      setPanel("properties");
      return next;
    } catch (error) {
      tell((error as Error).message);
    }
  }
  function step(redo: boolean) {
    const log = history.current;
    const target = (redo ? log.future : log.past).pop();
    if (!target) return;
    (redo ? log.past : log.future).push(frame);
    blur();
    show(target);
  }
  function select(id: string) {
    blur();
    setPanel("properties");
    show({ ...frame, selected: id });
  }
  function open(list: Group, page = 0) {
    blur();
    show({
      draft,
      scope: list.id,
      selected: index.owner.get(list.id)!.id,
      page,
    });
    setPanel("none");
  }
  function go(id: string) {
    blur();
    showReview(false);
    setPanel("properties");
    show({ draft, ...location(draft, index, id) });
  }
  function connect(a: string, b: string) {
    choosePort(undefined);
    edit(() => wire(frame, index, a, b));
  }
  function port(key: string) {
    tell("");
    if (key === pending) return choosePort(undefined);
    if (pending) return connect(pending, key);
    choosePort(key);
    if (key.startsWith("input:")) setPanel("blocks");
  }
  const input = pending?.startsWith("input:") ? pending.slice(6) : undefined;
  const add = (choice: Choice, socket = input, at?: number, branch?: Group) =>
    edit(() => {
      const target = branch
        ? {
            draft,
            scope: branch.id,
            selected: index.owner.get(branch.id)!.id,
            page: 0,
          }
        : frame;
      const order = pending?.startsWith("next:")
        ? scope.items.findIndex((n) => n.id === pending.slice(5)) + 1
        : pending?.startsWith("before:")
          ? scope.items.findIndex((n) => n.id === pending.slice(7))
          : undefined;
      return placeBlock(
        target,
        index,
        choice,
        cpp,
        socket,
        branch ? undefined : (at ?? order),
      );
    });

  if (review)
    return (
      <Review
        {...{ source, original, issue, busy, go, apply, saveCopy }}
        back={() => showReview(false)}
      />
    );
  const loose = draft.loose.length;
  const pages = Math.ceil(board.total / pageSize);
  return (
    <div
      className="visual-editor"
      data-panel={panel}
      onKeyDown={(event) => {
        if (
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          event.key.toLowerCase() === "z" &&
          !(event.target as Element).matches("input,textarea,select")
        ) {
          event.preventDefault();
          event.stopPropagation();
          step(event.shiftKey);
        }
      }}
    >
      <div className="visual-toolbar">
        <button
          className="visual-toggle"
          aria-pressed={panel === "blocks"}
          onClick={() => setPanel(panel === "blocks" ? "none" : "blocks")}
        >
          <Blocks />
          Blocks
        </button>
        <IconButton
          label="Up one board"
          textLabel="Up"
          disabled={scope.id === bodies(draft.program)[0].id}
          onClick={() => go(startNode.id)}
        >
          <ArrowUp />
        </IconButton>
        <select
          aria-label="Current board"
          value={scope.id}
          onChange={(event) => open(index.lists.get(event.target.value)!)}
        >
          {options.map(({ list, label }) => (
            <option key={list.id} value={list.id}>
              {label}
            </option>
          ))}
        </select>
        {pages > 1 && (
          <div className="visual-row">
            <IconButton
              label="Previous steps"
              textLabel="Prev"
              disabled={page === 0}
              onClick={() => open(scope, page - 1)}
            >
              <ChevronLeft />
            </IconButton>
            {page + 1}/{pages}
            <IconButton
              label="Next steps"
              textLabel="Next"
              disabled={page + 1 >= pages}
              onClick={() => open(scope, page + 1)}
            >
              <ChevronRight />
            </IconButton>
          </div>
        )}
        <span className="fill" />
        <button
          className="visual-toggle"
          aria-pressed={panel === "properties"}
          onClick={() =>
            setPanel(panel === "properties" ? "none" : "properties")
          }
        >
          <SlidersHorizontal />
          Properties
        </button>
        <IconButton
          label="Undo visual change"
          textLabel="Undo"
          disabled={!history.current.past.length}
          onClick={() => step(false)}
        >
          <Undo2 />
        </IconButton>
        <IconButton
          label="Redo visual change"
          textLabel="Redo"
          disabled={!history.current.future.length}
          onClick={() => step(true)}
        >
          <Redo2 />
        </IconButton>
        <button
          ref={reviewButton}
          className="primary"
          onClick={() => showReview(true)}
        >
          <Braces />
          Review code
        </button>
      </div>
      {incomplete && (
        <div className="map-warning">
          <TriangleAlert />
          Some syntax is incomplete or unrecognized. Check source blocks in the
          review.
        </div>
      )}
      <div className="visual-panes">
        <Palette
          cpp={cpp}
          key={String(!!input)}
          index={index}
          scope={scope}
          frame={frame}
          replace={input}
          add={add}
        />
        <BoardView
          key={scope.id + ":" + page}
          layouts={layouts}
          {...{ board, scope, pending, port, select, open, connect }}
          selected={selected.id}
          drop={add}
        />
        <Inspector
          key={selected.id}
          {...{
            index,
            frame,
            selected,
            edit,
            select,
            open,
            port,
            pending,
            blur,
            indent,
          }}
        />
      </div>
      <div className="map-summary visual-summary">
        <span className={dirty ? "mint" : ""}>
          {dirty ? "Draft" : "Original"} · {board.total}{" "}
          {board.total === 1 ? "step" : "steps"}
        </span>
        {loose > 0 && (
          <button
            className="warning"
            onClick={() => go(draft.loose[0].node.id)}
          >
            {loose} unconnected
          </button>
        )}
        <span className="fill" />
        {message ? (
          <span role="alert" className="warning">
            {message}
          </span>
        ) : (
          <span className={pending ? "mint" : "visual-hint"} role="status">
            {guidance(pending)}
          </span>
        )}
        {(pending || message) && (
          <IconButton
            label="Cancel connection or dismiss message"
            textLabel="Cancel"
            onClick={() => {
              choosePort(undefined);
              tell("");
            }}
          >
            <X />
          </IconButton>
        )}
      </div>
    </div>
  );
}
