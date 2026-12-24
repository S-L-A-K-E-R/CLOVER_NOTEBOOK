// The minimap: a small colored preview of a whole file or notebook beside its
// scrollbar. It shows how long the code is and where you are, and a click or a
// drag moves there. Only the part of the map in the window is ever drawn, so
// the length of a file does not matter.
//
// The map sits inside the element that scrolls, stuck to its right edge. The
// mouse wheel, the scrollbar and the width of the code then need no extra work.
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { colorSpans } from "../editor/codeColors";
import {
  lineRuns,
  mapLayout,
  scrollByDrag,
  scrollToPoint,
  type MapView,
  type Run,
} from "../minimap";
import { interfaceScale } from "./scale";
import type { SleepingCode } from "./SleepingCode";
import "./minimap.css";

// At the design size, in px. Every line of code is two pixels high in the map
// and every character one pixel wide.
const linePixels = 2,
  characterPixels = 1,
  inset = 5;
const widest = 112,
  narrowest = 64,
  // Below this width, the code needs all the room.
  smallestView = 620,
  // What the code keeps at least, however large the map is
  codeRoom = smallestView - narrowest;
// The line height in style.css
const lineRatio = 1.65;

export type Brush = {
  // The visible part, in pixels of the real content
  from: number;
  to: number;
  // Positions are in pixels of the real content from here on. Words start at
  // `left` and are measured in characters.
  characterWidth: number;
  words: (top: number, height: number, runs: Run[], left?: number) => void;
  panel: (top: number, height: number, fill: string, edge?: string) => void;
  mark: (top: number, height: number, color: string) => void;
};
// A piece of the content, in pixels from its top.
export type Piece = {
  top: number;
  bottom: number;
  draw: (brush: Brush) => void;
};

export class Minimap {
  private host: HTMLElement;
  private scroller: HTMLElement;
  private measure: () => Piece[];
  private resized?: () => void;
  private canvas = document.createElement("canvas");
  private slider = document.createElement("div");
  private resizes = new ResizeObserver(() => this.fit());
  // The theme, the zoom and the look of the map are all set on the root element.
  private styles = new MutationObserver(() => this.fit());
  private frame = 0;
  private pieces: Piece[] | undefined;
  private width = 0;

  constructor(
    host: HTMLElement,
    scroller: HTMLElement,
    measure: () => Piece[],
    resized?: () => void,
  ) {
    this.host = host;
    this.scroller = scroller;
    this.measure = measure;
    this.resized = resized;
    host.classList.add("minimap");
    // The scrollbar already offers the same to assistive technology.
    host.setAttribute("aria-hidden", "true");
    host.hidden = true;
    this.slider.className = "minimap-slider";
    host.append(this.canvas, this.slider);
    host.addEventListener("pointerdown", this.press);
    scroller.addEventListener("scroll", this.redraw, { passive: true });
    this.resizes.observe(scroller);
    this.styles.observe(document.documentElement, {
      attributeFilter: ["style"],
    });
  }

  // The room it takes from the code.
  get room() {
    return this.width;
  }

  // Call this when the content changed. It draws once per frame at most.
  refresh() {
    this.pieces = undefined;
    this.redraw();
  }

  observe(content: Element) {
    this.resizes.observe(content);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.resizes.disconnect();
    this.styles.disconnect();
    this.scroller.removeEventListener("scroll", this.redraw);
    this.host.removeEventListener("pointerdown", this.press);
    this.host.replaceChildren();
  }

  private redraw = () => {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  };

  private fit() {
    const scale = interfaceScale();
    const available = this.scroller.offsetWidth / scale;
    const wanted =
      Math.max(narrowest, Math.min(widest, available / 10)) * this.size();
    const width =
      available < smallestView
        ? 0
        : Math.round(Math.min(wanted, available - codeRoom) * scale);
    if (width !== this.width) {
      this.width = width;
      this.host.hidden = !width;
      this.host.style.width = width + "px";
      this.resized?.();
    }
    this.refresh();
  }

  private size() {
    return parseFloat(
      document.documentElement.style.getPropertyValue("--minimap-size") || "1",
    );
  }

  // Sizes in device pixels are whole numbers, so that lines stay sharp.
  private sizes() {
    const root = getComputedStyle(this.host);
    const font =
      parseFloat(root.getPropertyValue("--font")) * 16 * interfaceScale();
    const ratio = window.devicePixelRatio || 1;
    const enlarged = interfaceScale() * this.size() * ratio;
    // At the usual size, a line needs a second pixel to stand apart.
    const line = Math.max(
      this.size() < 1 ? 1 : 2,
      Math.round(linePixels * enlarged),
    );
    return {
      ratio,
      line,
      character: characterPixels * enlarged,
      characterWidth:
        font * parseFloat(root.getPropertyValue("--character-width")),
      scale: line / ratio / (font * lineRatio),
    };
  }

  private view(scale: number): MapView {
    const { scrollHeight, clientHeight, scrollTop } = this.scroller;
    return {
      contentHeight: scrollHeight,
      viewHeight: clientHeight,
      scrollTop,
      mapHeight: clientHeight,
      scale,
    };
  }

  private draw() {
    if (!this.width || !this.host.offsetHeight) return;
    const { ratio, line, character, characterWidth, scale } = this.sizes();
    const view = this.view(scale);
    const { offset, slider } = mapLayout(view);
    this.slider.hidden = !slider;
    if (slider) {
      this.slider.style.transform = `translateY(${slider.top}px)`;
      this.slider.style.height = slider.height + "px";
    }
    this.pieces ??= this.measure();

    const { canvas } = this;
    const width = Math.round(this.width * ratio),
      height = Math.round(view.mapHeight * ratio);
    // Setting the size also clears the canvas, but is slower than clearing.
    if (canvas.width !== width || canvas.height !== height)
      Object.assign(canvas, { width, height });
    const c = canvas.getContext("2d")!;
    c.clearRect(0, 0, width, height);

    // The final colors. Computed ones are still moving after a theme change.
    const { style } = document.documentElement;
    const known = new Map<string, string>();
    const paint = (name: string) => {
      let color = known.get(name);
      if (!color)
        known.set(name, (color = style.getPropertyValue("--" + name)));
      c.fillStyle = color;
    };
    const above = Math.round(offset * ratio);
    const toY = (y: number) => Math.round(y * scale * ratio) - above;
    const start = Math.round(inset * interfaceScale() * ratio);
    const brush: Brush = {
      from: above / ratio / scale,
      to: (above + height) / ratio / scale,
      characterWidth,
      words(top, height, runs, left = 0) {
        const y = toY(top);
        const size = Math.max(1, Math.round(height * scale * ratio));
        const thickness = Math.max(1, Math.round(size * 0.6));
        // One pixel is thin, so soften the gap between lines instead of
        // leaving it empty.
        const soften = size === 2;
        for (const { column, length, color } of runs) {
          const x = start + Math.round((left + column) * character);
          if (x > width) break;
          const end = start + Math.round((left + column + length) * character);
          paint(color);
          c.fillRect(x, y, Math.max(1, end - x), thickness);
          if (soften) {
            c.globalAlpha = 0.35;
            c.fillRect(x, y + 1, Math.max(1, end - x), 1);
            c.globalAlpha = 1;
          }
        }
      },
      panel(top, height, fill, edge) {
        const y = toY(top),
          size = Math.max(line, toY(top + height) - y);
        if (edge) {
          paint(edge);
          c.fillRect(0, y, width, size);
        }
        const border = edge ? 1 : 0;
        paint(fill);
        c.fillRect(border, y + border, width - 2 * border, size - 2 * border);
      },
      mark(top, height, color) {
        const y = toY(top);
        paint(color);
        c.fillRect(0, y, Math.round(2 * ratio), toY(top + height) - y);
      },
    };
    for (const piece of this.pieces)
      if (piece.bottom > brush.from && piece.top < brush.to) piece.draw(brush);
  }

  private press = (event: PointerEvent) => {
    if (event.button !== 0) return;
    // Keep the cursor and the focus in the code.
    event.preventDefault();
    const { host, scroller, slider } = this;
    const { scale } = this.sizes();
    if (event.target !== slider)
      scroller.scrollTop = scrollToPoint(
        this.view(scale),
        event.clientY - host.getBoundingClientRect().top,
      );
    const from = scroller.scrollTop;
    const move = (e: PointerEvent) => {
      scroller.scrollTop = scrollByDrag(
        this.view(scale),
        from,
        e.clientY - event.clientY,
      );
    };
    const stop = new AbortController();
    const { signal } = stop;
    host.setPointerCapture(event.pointerId);
    host.dataset.dragging = "";
    host.addEventListener("pointermove", move, { signal });
    host.addEventListener(
      "lostpointercapture",
      () => {
        stop.abort();
        delete host.dataset.dragging;
      },
      { signal },
    );
  };
}

// The words of each line, kept until the text or its colors change.
type Lines = { doc: unknown; tree: unknown; runs: Map<number, Run[]> };
const read = new WeakMap<object, Lines>();
// More never fits, and a line can be a megabyte long.
const longest = 400;

// `owner` is what shows this state, now and after edits.
function runsAt(owner: object, state: EditorState, from: number) {
  const tree = syntaxTree(state);
  let lines = read.get(owner);
  if (lines?.doc !== state.doc || lines.tree !== tree)
    read.set(owner, (lines = { doc: state.doc, tree, runs: new Map() }));
  let runs = lines.runs.get(from);
  if (!runs) {
    const to = Math.min(state.doc.lineAt(from).to, from + longest);
    runs = lineRuns(
      state.sliceDoc(from, to),
      colorSpans(state, from, to),
      state.tabSize,
    );
    lines.runs.set(from, runs);
  }
  return runs;
}

// The code of an editor whose text starts at `top`. Follows folded and wrapped
// lines, because it asks the editor where each line is. An editor that was
// never in view only guesses that, so pass the real height if it can be one.
export function codePiece(
  view: EditorView,
  top: number,
  realHeight?: number,
): Piece {
  const end = view.state.doc.length;
  const known = view.lineBlockAt(end).bottom;
  const stretch = realHeight ? realHeight / known : 1;
  return {
    top,
    bottom: top + known * stretch,
    draw(brush) {
      let block = view.lineBlockAtHeight(
        Math.max(0, brush.from - top) / stretch,
      );
      while (top + block.top * stretch < brush.to) {
        const start = top + block.top * stretch;
        const rows = Math.max(
          1,
          Math.round(block.height / view.defaultLineHeight),
        );
        const height = (block.height * stretch) / rows;
        const runs = runsAt(view, view.state, block.from);
        if (rows === 1) brush.words(start, height, runs);
        else {
          // Nearly where the editor breaks the line, which is close enough.
          const last = runs.at(-1);
          const columns = last
            ? Math.ceil((last.column + last.length) / rows)
            : 1;
          for (let row = 0; row < rows; row++)
            brush.words(
              start + row * height,
              height,
              runs
                .filter((run) => Math.floor(run.column / columns) === row)
                .map((run) => ({ ...run, column: run.column % columns })),
            );
        }
        if (block.to >= end) break;
        block = view.lineBlockAt(block.to + 1);
      }
    },
  };
}

// The same for code that has no editor yet, where all lines are equally high.
export function sleepingPiece(
  code: SleepingCode,
  top: number,
  height: number,
): Piece {
  return {
    top,
    bottom: top + height,
    draw(brush) {
      const { state } = code;
      ensureSyntaxTree(state, state.doc.length, 20);
      const row = height / state.doc.lines;
      const first = Math.max(0, Math.floor((brush.from - top) / row));
      const last = Math.min(state.doc.lines, Math.ceil((brush.to - top) / row));
      for (let i = first; i < last; i++)
        brush.words(
          top + i * row,
          row,
          runsAt(code, state, state.doc.line(i + 1).from),
        );
    },
  };
}

const looksDifferent = (update: ViewUpdate) =>
  update.docChanged ||
  update.geometryChanged ||
  syntaxTree(update.startState) !== syntaxTree(update.state);

const plugin = ViewPlugin.fromClass(
  class {
    host = document.createElement("div");
    map: Minimap;
    constructor(view: EditorView) {
      view.scrollDOM.append(this.host);
      this.map = new Minimap(
        this.host,
        view.scrollDOM,
        () => [codePiece(view, view.documentPadding.top)],
        // Wrapped lines break elsewhere when the map takes more or less room.
        () => view.requestMeasure(),
      );
    }
    update(update: ViewUpdate) {
      if (looksDifferent(update)) this.map.refresh();
    }
    destroy() {
      this.map.destroy();
      this.host.remove();
    }
  },
  {
    // Moving the cursor along a long line must not leave it under the map.
    provide: (plugin) =>
      EditorView.scrollMargins.of((view) => ({
        right: view.plugin(plugin)?.map.room ?? 0,
      })),
  },
);
export const editorMinimap = plugin;

// The editors of notebook cells share the notebook's map, so they tell it when
// they look different.
export const codeChanged = "clover-code-changed";
export const announceChanges = EditorView.updateListener.of((update) => {
  if (looksDifferent(update))
    update.view.dom.dispatchEvent(new Event(codeChanged, { bubbles: true }));
});
