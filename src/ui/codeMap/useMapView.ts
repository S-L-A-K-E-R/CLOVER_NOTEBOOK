import {
  useLayoutEffect,
  useRef,
  useState,
  type SVGProps,
  type TouchEvent,
} from "react";
import {
  bounds,
  cardId,
  center,
  header,
  type Diagram,
  type Point,
} from "../../codeMap/layout";
import type { MapSymbol, Site } from "../../codeMap/model";
import { interfaceScale } from "../scale";

type Camera = Point & { zoom: number };
type Pinch = Point & { distance: number };

function fingers(event: TouchEvent<SVGSVGElement>): Pinch {
  const [a, b] = [event.touches[0], event.touches[1]];
  const rect = event.currentTarget.getBoundingClientRect();
  const scale = interfaceScale();
  return {
    x: ((a.clientX + b.clientX - rect.width) / 2 - rect.left) / scale,
    y: ((a.clientY + b.clientY - rect.height) / 2 - rect.top) / scale,
    distance: Math.max(
      1,
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    ),
  };
}
type Drag = Point & {
  pointer: number;
  start: Camera;
  card?: number;
  origin?: Point;
  owner?: number;
};

export type Interaction = {
  diagram: Diagram;
  position: (id: number, point?: Point) => void;
  selected: MapSymbol;
  select: (id: number) => void;
  jump: (site: Site) => void;
  focus: boolean;
  variables: boolean;
  request: number;
};

// Keep navigation in design pixels, independent of the page's zoom. The
// SVG viewBox handles all drawing and hit testing at the resulting scale.
export function useMapView({
  diagram,
  position,
  selected,
  select,
  jump,
  focus,
  variables,
  request,
}: Interaction) {
  const svg = useRef<SVGSVGElement>(null);
  const [size, resize] = useState({ width: 800, height: 500 });
  const [camera, move] = useState<Camera>();
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const pinch = useRef<{ anchor: Point; factor: number } | null>(null);
  const frame = bounds(diagram.cards);
  const fit = Math.min(
    1.15,
    size.width / frame.width,
    size.height / frame.height,
  );
  const home = { ...center(frame), zoom: fit };
  const active =
    diagram.cards.get(selected.id) ?? diagram.cards.get(cardId(selected))!;
  const view =
    camera ??
    (fit < 0.25
      ? {
          ...center(active),
          zoom: Math.min(
            0.8,
            size.width / (active.width + 24),
            size.height / (active.height + 24),
          ),
        }
      : home);
  const width = size.width / view.zoom,
    height = size.height / view.zoom;
  const box = { x: view.x - width / 2, y: view.y - height / 2, width, height };

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) => {
      const ui = interfaceScale();
      if (e.contentRect.width && e.contentRect.height)
        resize({
          width: e.contentRect.width / ui,
          height: e.contentRect.height / ui,
        });
    });
    observer.observe(svg.current!);

    return () => observer.disconnect();
  }, []);

  function reveal(id: number) {
    const card = diagram.cards.get(id)!;
    if (
      card.x < box.x ||
      card.y < box.y ||
      card.x + card.width > box.x + width ||
      card.y + card.height > box.y + height
    )
      move({ ...center(card), zoom: view.zoom });
  }
  useLayoutEffect(() => {
    if (!drag.current) reveal(active.symbol.id);
  }, [selected.id, active.symbol.id, request]);

  const clampZoom = (zoom: number) =>
    Math.max(Math.min(fit, 0.2), Math.min(3, zoom));
  function zoomTo(value: number, x = 0, y = 0) {
    const zoom = clampZoom(value);
    const delta = 1 / view.zoom - 1 / zoom;
    move({ x: view.x + x * delta, y: view.y + y * delta, zoom });
  }

  // Reset the camera when automatic layout changes, while keeping the
  // toolbar mounted so a keyboard user doesn't lose the focused button.
  const focused = focus ? cardId(selected) : undefined;
  useLayoutEffect(() => {
    move(undefined);
  }, [focused, variables]);

  const events: SVGProps<SVGSVGElement> = {
    onTouchStart(event) {
      if (event.touches.length !== 2) return;
      drag.current = null;
      moved.current = true;
      const { x, y, distance } = fingers(event);
      pinch.current = {
        anchor: { x: view.x + x / view.zoom, y: view.y + y / view.zoom },
        factor: view.zoom / distance,
      };
    },
    onTouchMove(event) {
      if (!pinch.current || event.touches.length !== 2) return;
      // Keep the original point in the drawing under the moving midpoint.
      const { anchor, factor } = pinch.current;
      const { x, y, distance } = fingers(event);
      const zoom = clampZoom(distance * factor);
      move({ x: anchor.x - x / zoom, y: anchor.y - y / zoom, zoom });
    },
    onTouchEnd() {
      pinch.current = null;
    },
    onTouchCancel() {
      pinch.current = null;
    },
    onWheel(e) {
      if (e.ctrlKey || e.metaKey || !e.deltaY) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const scale = interfaceScale();
      zoomTo(
        view.zoom * Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * 0.0018),
        (e.clientX - rect.x - rect.width / 2) / scale,
        (e.clientY - rect.y - rect.height / 2) / scale,
      );
    },
    onPointerDown(e) {
      if (e.button !== 0 || !e.isPrimary) return;
      const target = e.target as SVGElement;
      const id = target.closest("[data-card]")?.getAttribute("data-card");
      const state: Drag = {
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        start: view,
      };
      if (id) {
        const parent = diagram.cards.get(Number(id))!;
        state.card = Number(
          target.closest("[data-symbol]")?.getAttribute("data-symbol") ?? id,
        );
        state.owner =
          state.card === parent.symbol.id
            ? parent.symbol.owner
            : parent.symbol.id;
        if (state.card === parent.symbol.id) state.origin = parent;
        else {
          const rect = e.currentTarget.getBoundingClientRect();
          const scale = view.zoom * interfaceScale();
          state.origin = {
            x: box.x + (e.clientX - rect.left) / scale - parent.width / 2,
            y: box.y + (e.clientY - rect.top) / scale - header / 2,
          };
        }
      }
      drag.current = state;
      moved.current = false;
      target.setPointerCapture(e.pointerId);
    },
    onPointerMove(e) {
      const state = drag.current;
      if (!state || state.pointer !== e.pointerId) return;
      const dx = e.clientX - state.x,
        dy = e.clientY - state.y;
      if (!moved.current && Math.hypot(dx, dy) < 4) return;
      const scale = interfaceScale() * state.start.zoom;
      const card = state.card;
      if (card === undefined || !state.origin) {
        move({
          ...state.start,
          x: state.start.x - dx / scale,
          y: state.start.y - dy / scale,
        });
      } else {
        // Keep the viewport fixed while a card changes the map bounds.
        if (!moved.current) move(state.start);
        position(card, {
          x: state.origin.x + dx / scale,
          y: state.origin.y + dy / scale,
        });
      }
      moved.current = true;
    },
    onPointerUp(e) {
      const state = drag.current;
      if (!state || state.pointer !== e.pointerId) return;
      // Unpinning removes the capture target before lostpointercapture
      // can bubble through this SVG. End the drag here, too.
      drag.current = null;
      if (
        !moved.current ||
        state.owner === undefined ||
        state.card === undefined
      )
        return;
      const parent = diagram.cards.get(state.owner)!;
      const rect = e.currentTarget.getBoundingClientRect();
      const scale = view.zoom * interfaceScale();
      const x = box.x + (e.clientX - rect.left) / scale,
        y = box.y + (e.clientY - rect.top) / scale;
      if (
        x >= parent.x &&
        x <= parent.x + parent.width &&
        y >= parent.y &&
        y <= parent.y + parent.height
      )
        position(state.card);
    },
    onLostPointerCapture(e) {
      if (drag.current?.pointer === e.pointerId) drag.current = null;
    },
    onPointerCancel(e) {
      if (drag.current?.pointer === e.pointerId) drag.current = null;
    },
    onClick(e) {
      if (moved.current && e.detail > 0) return;
      const id = (e.target as SVGElement)
        .closest("[data-symbol]")
        ?.getAttribute("data-symbol");
      if (id) select(Number(id));
    },
    onDoubleClick(e) {
      const id = (e.target as SVGElement)
        .closest("[data-symbol]")
        ?.getAttribute("data-symbol");
      if (!moved.current && selected.site && id === String(selected.id))
        jump(selected.site);
    },
    onFocus(e) {
      if (!e.target.matches(":focus-visible")) return;
      const id = e.target.closest("[data-card]")?.getAttribute("data-card");
      if (id) reveal(Number(id));
    },
    onKeyDown(e) {
      const id = (e.target as SVGElement).getAttribute("data-symbol");
      if (!id) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        select(Number(id));
        return;
      }
      const card = diagram.cards.get(Number(id));
      if (!card || !e.key.startsWith("Arrow")) return;
      e.preventDefault();
      move(view);
      position(Number(id), {
        x:
          card.x +
          (e.key === "ArrowLeft" ? -12 : e.key === "ArrowRight" ? 12 : 0),
        y:
          card.y + (e.key === "ArrowUp" ? -12 : e.key === "ArrowDown" ? 12 : 0),
      });
    },
  };
  return {
    svg,
    events,
    box,
    view,
    frame,
    zoomTo,
    centerSelection: () => move({ ...center(active), zoom: 1 }),
    fitDiagram: () => move(home),
    resetView: () => move(undefined),
  };
}
