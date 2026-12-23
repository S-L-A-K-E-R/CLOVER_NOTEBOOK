// The minimap of a notebook: its cells in order, with their code, text, output
// and charts, each as tall as on the page.
import { EditorView } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { lineRuns } from "../minimap";
import {
  codeChanged,
  codePiece,
  Minimap,
  sleepingPiece,
  type Piece,
} from "./Minimap";
import { SleepingCode } from "./SleepingCode";

export function NotebookMinimap() {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<Minimap>(null);
  useEffect(() => {
    const scroller = host.current!.parentElement!;
    const sheet = scroller.querySelector<HTMLElement>(".sheet")!;
    const created = new Minimap(host.current!, scroller, () =>
      notebookPieces(sheet),
    );
    map.current = created;
    created.observe(sheet);
    const refresh = () => created.refresh();
    scroller.addEventListener(codeChanged, refresh);
    return () => {
      scroller.removeEventListener(codeChanged, refresh);
      created.destroy();
    };
  }, []);
  // The notebook renders again for every change of a cell.
  useEffect(() => map.current!.refresh());
  return <div ref={host} />;
}

// Offsets ignore movement, so a map drawn while cells glide to a new place
// already shows them there.
function topIn(sheet: HTMLElement, element: HTMLElement) {
  let top = 0;
  for (
    let node: HTMLElement | null = element;
    node && node !== sheet;
    node = node.offsetParent as HTMLElement | null
  )
    top += node.offsetTop + (node === element ? 0 : node.clientTop);
  return top;
}

function notebookPieces(sheet: HTMLElement): Piece[] {
  const pieces: Piece[] = [];
  // The same for every cell
  const code = sheet.querySelector(".cm-content, .sleeping-code");
  const padding = code ? parseFloat(getComputedStyle(code).paddingTop) : 0;
  const panel = (element: HTMLElement, fill: string, edge?: string) => {
    const top = topIn(sheet, element),
      height = element.offsetHeight;
    pieces.push({
      top,
      bottom: top + height,
      draw: (brush) => brush.panel(top, height, fill, edge),
    });
    return top;
  };
  for (const block of sheet.querySelectorAll<HTMLElement>(
    ":scope > .cell:not(.leaving) > .block",
  )) {
    if (!block.offsetHeight) continue;
    const prose = block.querySelector<HTMLElement>(":scope > .prose");
    if (prose) pieces.push(...prosePieces(prose, topIn(sheet, prose)));
    else panel(block, "cell", "line");
    const editor = block.querySelector<HTMLElement>(":scope > .editor");
    const view = editor && EditorView.findFromDOM(editor);
    if (view && editor.offsetHeight)
      pieces.push(
        codePiece(
          view,
          topIn(sheet, editor) + padding,
          view.contentDOM.offsetHeight - 2 * padding,
        ),
      );
    const sleeping = editor && SleepingCode.in(editor);
    if (sleeping && editor.offsetHeight)
      pieces.push(
        sleepingPiece(
          sleeping,
          topIn(sheet, editor) + padding,
          editor.offsetHeight - 2 * padding,
        ),
      );
    const output = block.querySelector<HTMLElement>(":scope > .output");
    if (output) {
      panel(output, "chart", "line");
      for (const text of output.querySelectorAll("pre"))
        pieces.push(outputPiece(text, topIn(sheet, text)));
      for (const picture of output.querySelectorAll<HTMLElement>("canvas, img"))
        panel(picture, "shade");
    }
    if (block.parentElement!.classList.contains("active")) {
      const top = topIn(sheet, block),
        height = block.offsetHeight;
      pieces.push({
        top,
        bottom: top + height,
        draw: (brush) => brush.mark(top, height, "accent"),
      });
    }
  }
  return pieces;
}

// The first lines of an output. The rest scrolls inside its own box.
function outputPiece(output: HTMLElement, top: number): Piece {
  return {
    top,
    bottom: top + output.offsetHeight,
    // Read here, because most outputs are outside the map.
    draw(brush) {
      const { lineHeight, paddingTop } = getComputedStyle(output);
      const height = parseFloat(lineHeight);
      const count = Math.floor(output.clientHeight / height);
      const color = output.classList.contains("error") ? "bad" : "muted";
      (output.firstChild?.nodeValue ?? "")
        .slice(0, 8000)
        .split("\n", count)
        .forEach((line, i) =>
          brush.words(
            top + parseFloat(paddingTop) + i * height,
            height,
            lineRuns(line.slice(0, 400), [], 8, color),
          ),
        );
    },
  };
}

// Reading where rendered text broke into lines takes time, and it only changes
// with the text or the width.
type Prose = { content: Node | null; size: string; lines: ProseLine[] };
type ProseLine = {
  top: number;
  left: number;
  width: number;
  height: number;
  text: string;
  color: string;
};
const measured = new WeakMap<HTMLElement, Prose>();

function proseLines(prose: HTMLElement) {
  const content = prose.firstChild,
    size = `${prose.clientWidth} ${prose.clientHeight}`;
  const known = measured.get(prose);
  if (known?.content === content && known.size === size) return known.lines;
  const lines: ProseLine[] = [];
  const origin = prose.getBoundingClientRect();
  const range = document.createRange();
  const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue!;
    if (!text.trim()) continue;
    const parent = node.parentElement!;
    const color = parent.closest("h1, h2, h3, h4, h5, h6")
      ? "accent"
      : parent.closest("a")
        ? "accent"
        : "soft";
    range.selectNodeContents(node);
    const boxes = [...range.getClientRects()];
    const total = boxes.reduce((sum, box) => sum + box.width, 0);
    let from = 0;
    for (const box of boxes) {
      // The browser does not tell which words are in a box, so share them out.
      const to = from + (text.length * box.width) / total;
      lines.push({
        top: box.top - origin.top,
        left: box.left - origin.left,
        width: box.width,
        height: box.height,
        text: text.slice(Math.round(from), Math.round(to)),
        color,
      });
      from = to;
    }
  }
  measured.set(prose, { content, size, lines });
  return lines;
}

function prosePieces(prose: HTMLElement, top: number): Piece[] {
  return proseLines(prose).map((line) => ({
    top: top + line.top,
    bottom: top + line.top + line.height,
    draw(brush) {
      // Letters differ in width here, unlike in code.
      const stretch =
        line.width / brush.characterWidth / (line.text.length || 1);
      brush.words(
        top + line.top,
        line.height,
        lineRuns(line.text, [], 1, line.color).map((run) => ({
          ...run,
          column: run.column * stretch,
          length: run.length * stretch,
        })),
        line.left / brush.characterWidth,
      );
    },
  }));
}
