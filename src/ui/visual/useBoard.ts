import {
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type PointerEvent,
} from "react";
import type { Point } from "../../codeMap/layout";
import { extent, point, type Board } from "../../visual/board";
import { interfaceScale } from "../scale";

type View = Point & { zoom: number };
export type BoardMemory = Map<
  string,
  { camera?: View; positions: Map<string, Point> }
>;
type Drag = Point & {
  pointer: number;
  start: View;
  card?: string;
  port?: string;
  origin?: Point;
};
type Pinch = { anchor: Point; factor: number };

function pinchPoint(touches: Map<number, Point>) {
  const [a, b] = touches.values();
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}

export function useBoard(
  board: Board,
  selected: string,
  connect: (a: string, b: string) => void,
  layouts: BoardMemory,
  key: string,
) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ width: 700, height: 560 });
  const [positions, place] = useState(
    () => layouts.get(key)?.positions ?? new Map<string, Point>(),
  );
  const [camera, move] = useState(() => layouts.get(key)?.camera);
  // Positions survive a visit to a branch or the review screen, but never
  // become a part of the user's file or workspace.
  useLayoutEffect(() => {
    layouts.set(key, { positions, camera });
  }, [key, positions, camera, layouts]);
  const [link, draw] = useState<{ port: string; end: Point }>();
  const drag = useRef<Drag | null>(null);
  const pinch = useRef<Pinch | null>(null);
  const touches = useRef(new Map<number, Point>());
  const moved = useRef(false);
  const frame = extent(board.cards, positions);
  const fit = Math.min(
    1.15,
    size.width / frame.width,
    size.height / frame.height,
  );
  function center(zoom: number): View {
    return {
      zoom,
      // When the whole graph would be too small to read, show the first
      // steps at the right and allow panning left to their inputs.
      x:
        Math.min(
          (size.width - frame.width * zoom) / 2,
          size.width - frame.width * zoom,
        ) -
        frame.x * zoom,
      y: Math.max(0, (size.height - frame.height * zoom) / 2) - frame.y * zoom,
    };
  }
  const view = camera ?? center(Math.max(0.68, Math.min(1, fit)));

  useLayoutEffect(() => {
    const stage = ref.current!;
    const observer = new ResizeObserver(([entry]) => {
      const scale = interfaceScale();
      resize({
        width: entry.contentRect.width / scale,
        height: entry.contentRect.height / scale,
      });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  function reveal(id: string, force = false) {
    const card = board.cards.get(id);
    if (!card) return;
    const pos = positions.get(id) ?? card;
    const x = view.x + pos.x * view.zoom,
      y = view.y + pos.y * view.zoom;
    const horizontal = x < 0 || x + card.width * view.zoom > size.width;
    const vertical = y < 0 || y + card.height * view.zoom > size.height;
    if (force || horizontal || vertical)
      move({
        zoom: view.zoom,
        x:
          force || horizontal
            ? size.width / 2 - (pos.x + card.width / 2) * view.zoom
            : view.x,
        y:
          force || vertical
            ? size.height / 2 - (pos.y + card.height / 2) * view.zoom
            : view.y,
      });
  }
  // Following the selection on every keystroke fights panning. Follow only
  // a new selection, and let an explicit Fit or Reset return to the overview.
  useLayoutEffect(() => {
    reveal(selected);
  }, [selected, size.width, size.height]);
  function local(event: { clientX: number; clientY: number }) {
    const rect = ref.current!.getBoundingClientRect();
    const scale = interfaceScale();
    return {
      x: (event.clientX - rect.left) / scale,
      y: (event.clientY - rect.top) / scale,
    };
  }
  function world(p: Point) {
    return { x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom };
  }
  function zoomTo(
    zoom: number,
    at: Point = { x: size.width / 2, y: size.height / 2 },
    anchor = world(at),
  ) {
    zoom = Math.max(Math.min(fit, 0.3), Math.min(2.4, zoom));
    move({ zoom, x: at.x - anchor.x * zoom, y: at.y - anchor.y * zoom });
  }
  function setPosition(id: string, p: Point) {
    place((old) => new Map(old).set(id, p));
  }
  function end(e: PointerEvent<HTMLDivElement>, cancel = false) {
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
    const action = drag.current;
    if (!action || action.pointer !== e.pointerId) return;
    drag.current = null;
    draw(undefined);
    if (action.port && moved.current && !cancel) {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const input = target?.closest<HTMLElement>("[data-input]")?.dataset.input;
      const other =
        target?.closest<HTMLElement>("[data-port]")?.dataset.port ??
        (input && action.port.startsWith("value:")
          ? "input:" + input
          : undefined);
      if (other && action.port !== other) connect(action.port, other);
    }
  }
  const events: HTMLAttributes<HTMLDivElement> = {
    onPointerDown(e) {
      if (e.button !== 0) return;
      const at = local(e);
      if (e.pointerType === "touch") {
        touches.current.set(e.pointerId, at);
        if (touches.current.size >= 2) {
          const p = pinchPoint(touches.current);
          pinch.current = { anchor: world(p), factor: view.zoom / p.distance };
          drag.current = null;
          moved.current = true;
          draw(undefined);
          return;
        }
      }
      moved.current = false;
      const target = e.target as Element;
      const handle = target.closest<HTMLElement>("[data-grip],[data-port]");
      if (!handle && target.closest("button")) return;
      const card = handle?.dataset.grip;
      (handle ?? e.currentTarget).setPointerCapture(e.pointerId);
      drag.current = {
        ...at,
        pointer: e.pointerId,
        start: view,
        card,
        port: handle?.dataset.port,
        origin: card
          ? (positions.get(card) ?? board.cards.get(card))
          : undefined,
      };
    },
    onPointerMove(e) {
      const action = drag.current;
      if (!action && !pinch.current) return;
      const at = local(e);
      if (touches.current.has(e.pointerId))
        touches.current.set(e.pointerId, at);
      if (pinch.current) {
        const p = pinchPoint(touches.current);
        zoomTo(p.distance * pinch.current.factor, p, pinch.current.anchor);
        return;
      }
      if (!action || action.pointer !== e.pointerId) return;
      const dx = at.x - action.x,
        dy = at.y - action.y;
      if (!moved.current && Math.hypot(dx, dy) < 4) return;
      moved.current = true;
      const { start, card, port, origin } = action;
      if (port) draw({ port, end: world(at) });
      else if (card && origin) {
        move(start);
        setPosition(card, {
          x: origin.x + dx / start.zoom,
          y: origin.y + dy / start.zoom,
        });
      } else move({ ...start, x: start.x + dx, y: start.y + dy });
    },
    onPointerUp: (e) => end(e),
    onPointerCancel: (e) => end(e, true),
    onClickCapture(e) {
      if (moved.current && e.detail) {
        e.stopPropagation();
        moved.current = false;
      }
    },
    onWheel(e) {
      zoomTo(
        view.zoom * Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.002),
        local(e),
      );
    },
    onKeyDown(e) {
      const id = (e.target as HTMLElement).dataset.grip;
      if (
        !id ||
        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      )
        return;
      e.preventDefault();
      move(view);
      const old = positions.get(id) ?? board.cards.get(id)!;
      const step = e.shiftKey ? 32 : 8;
      setPosition(id, {
        x:
          old.x +
          step *
            (Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")),
        y:
          old.y +
          step * (Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")),
      });
    },
    onFocus(e) {
      // A focused, absolutely positioned control must not scroll the stage.
      e.currentTarget.scrollTo(0, 0);
      if (e.target.matches(":focus-visible")) {
        const id = e.target.closest<HTMLElement>("[data-node]")?.dataset.node;
        if (id) reveal(id);
      }
    },
  };
  const origin = link && board.ports.get(link.port);
  return {
    ref,
    events,
    view,
    positions,
    droppedAt: (event: { clientX: number; clientY: number }) =>
      world(local(event)),
    position: (id: string, at: Point) => {
      move(view);
      setPosition(id, at);
    },
    zoomTo,
    reset: () => {
      place(new Map());
      move(undefined);
    },
    fit: () => move(center(fit)),
    centerSelection: () => reveal(selected, true),
    dragging:
      origin && link
        ? {
            from: point(board, positions, origin),
            to: link.end,
            port: link.port,
          }
        : undefined,
  };
}
