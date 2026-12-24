import {
  getDocument,
  GlobalWorkerOptions,
  InvalidPDFException,
  PasswordResponses,
  TextLayer,
  VerbosityLevel,
  type PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import rendererUrl from "pdfjs-dist/legacy/build/pdf.renderer.min.mjs?url";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { Size } from "./layout.ts";
import { joinPieces, type PageText, type Piece } from "./search.ts";
import { t } from "../i18n/translate.ts";

// Reads PDFs with PDF.js, which works in two workers of its own: one reads the
// file and one draws the pages, so a heavy page does not freeze Clover. Load
// this module only once a PDF is opened. PDF.js runs no script from a PDF
// unless it is given its sandbox for them, which Clover leaves out.

GlobalWorkerOptions.workerSrc = workerUrl;
GlobalWorkerOptions.rendererSrc = rendererUrl;

// What only some PDFs need: tables for East Asian text, fonts to replace the
// ones that a file names but does not contain, and decoders for rare images.
const extras = import.meta.glob<string>(
  [
    "/node_modules/pdfjs-dist/cmaps/*.bcmap",
    "/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}",
    "/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg}.wasm",
  ],
  { query: "?url&no-inline", import: "default", eager: true },
);
const extraUrls = new Map(
  Object.entries(extras).map(([path, url]) => [
    path.slice(path.lastIndexOf("/") + 1),
    url,
  ]),
);
class Extras {
  async fetch({ filename }: { filename: string }) {
    const url = extraUrls.get(filename);
    if (!url) throw Error(t("PDF.js has no file {filename}", { filename }));
    const response = await fetch(url);
    if (!response.ok)
      throw Error(t("Could not download {filename}", { filename }));
    return new Uint8Array(await response.arrayBuffer());
  }
}

// PDFs measure in points, 72 to an inch, and browsers in pixels, 96 to an inch.
const actualSize = 96 / 72;
// Larger drawings take too much memory. Beyond this a page gets less sharp.
const mostPixels = 24_000_000;

/** A link: to a web address, or to a place in this file. */
export type PdfLink = {
  // In parts of the page's size.
  left: number;
  top: number;
  width: number;
  height: number;
  url?: string;
  target?: unknown;
};
export type Place = { page: number; y: number };
export type PdfProblem = "damaged" | "failed";
export type PdfFile = Awaited<ReturnType<typeof openPdf>["file"]>;

export const pdfProblem = (error: unknown): PdfProblem =>
  error instanceof InvalidPDFException ? "damaged" : "failed";

const sizeOf = (page: PDFPageProxy): Size => {
  const { width, height } = page.getViewport({ scale: actualSize });
  return { width, height };
};
const within = (part: number) => Math.max(0, Math.min(1, part || 0));

/**
 * Opens a PDF. `askPassword` is called when it is protected, and again after a
 * wrong password. Always call `close`, which also stops the workers.
 */
export function openPdf(
  bytes: Uint8Array,
  askPassword: (answer: (password: string) => void, wrong: boolean) => void,
) {
  const task = getDocument({
    // PDF.js takes the bytes for itself, so give it a copy.
    data: bytes.slice(),
    BinaryDataFactory: Extras,
    useWorkerFetch: false,
    verbosity: VerbosityLevel.ERRORS,
  });
  task.onPassword = (answer: (password: string) => void, reason: number) =>
    askPassword(answer, reason === PasswordResponses.INCORRECT_PASSWORD);

  async function read() {
    const pdf = await task.promise;
    const texts = new Map<number, ReturnType<typeof readText>>();
    const page = (index: number) => pdf.getPage(index + 1);

    async function readText(index: number) {
      const content = await (await page(index)).getTextContent();
      return { content, ...joinPieces(content.items as Piece[]) };
    }
    function text(index: number) {
      let found = texts.get(index);
      if (!found) texts.set(index, (found = readText(index)));
      return found;
    }

    return {
      pageCount: pdf.numPages,
      firstSize: sizeOf(await page(0)),
      size: async (index: number) => sizeOf(await page(index)),
      text: text as (index: number) => Promise<PageText>,

      /** Draws a page. `width` is in CSS pixels. */
      draw(index: number, width: number, pixelRatio: number) {
        let drawing: { cancel(): void } | undefined;
        let cancelled = false;
        async function run() {
          const source = await page(index);
          if (cancelled) return;
          const natural = source.getViewport({ scale: 1 });
          const height = (width * natural.height) / natural.width;
          const ratio = Math.min(
            pixelRatio,
            Math.sqrt(mostPixels / (width * height)),
          );
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(width * ratio));
          canvas.height = Math.max(1, Math.round(height * ratio));
          const viewport = source.getViewport({
            scale: canvas.width / natural.width,
          });
          const task = source.render({ canvas, viewport });
          drawing = task;
          await task.promise;
          return canvas;
        }
        return {
          canvas: run(),
          cancel() {
            cancelled = true;
            drawing?.cancel();
          },
        };
      },

      /**
       * Fills `container` with invisible text on top of the drawing, to select
       * and to highlight. Returns one element for each piece of text.
       */
      async addText(index: number, container: HTMLElement) {
        const [source, { content }] = await Promise.all([
          page(index),
          text(index),
        ]);
        const layer = new TextLayer({
          textContentSource: content,
          container,
          viewport: source.getViewport({ scale: actualSize }),
        });
        await layer.render();
        return layer.textDivs;
      },

      async links(index: number): Promise<PdfLink[]> {
        const source = await page(index);
        const viewport = source.getViewport({ scale: 1 });
        const links: PdfLink[] = [];
        for (const note of await source.getAnnotations()) {
          if (note.subtype !== t("Link") || !(note.url || note.dest)) continue;
          const [left, bottom, right, top] = note.rect;
          const [x1, y1] = viewport.convertToViewportPoint(left, bottom);
          const [x2, y2] = viewport.convertToViewportPoint(right, top);
          links.push({
            left: Math.min(x1, x2) / viewport.width,
            top: Math.min(y1, y2) / viewport.height,
            width: Math.abs(x2 - x1) / viewport.width,
            height: Math.abs(y2 - y1) / viewport.height,
            // PDF.js leaves out addresses that could run a script.
            url: note.url,
            target: note.dest,
          });
        }
        return links;
      },

      /** Where a link inside the file leads. */
      async place(target: unknown): Promise<Place | undefined> {
        const goal =
          typeof target === "string"
            ? await pdf.getDestination(target)
            : target;
        if (!Array.isArray(goal)) return;
        const [ref, kind, ...values] = goal;
        const index =
          typeof ref === "number" ? ref : await pdf.getPageIndex(ref);
        if (index < 0 || index >= pdf.numPages) return;
        const y =
          kind?.name === "XYZ"
            ? values[1]
            : /^FitB?H$/.test(kind?.name)
              ? values[0]
              : undefined;
        if (typeof y !== "number") return { page: index, y: 0 };
        const viewport = (await page(index)).getViewport({ scale: 1 });
        const [, top] = viewport.convertToViewportPoint(0, y);
        return { page: index, y: within(top / viewport.height) };
      },

      /** How far down its page a piece of text is, from 0 to 1. */
      async height(index: number, piece: number) {
        const [source, { content }] = await Promise.all([
          page(index),
          text(index),
        ]);
        const item = content.items[piece];
        if (!item || !("transform" in item)) return 0;
        const viewport = source.getViewport({ scale: 1 });
        const [, , , , x, y] = item.transform;
        const [, top] = viewport.convertToViewportPoint(x, y);
        return within(top / viewport.height);
      },

      /** The value of --total-scale-factor in the text for a page this wide. */
      async textScale(index: number, width: number) {
        const natural = (await page(index)).getViewport({ scale: 1 });
        return (natural.scale * width) / natural.width;
      },
    };
  }
  return { file: read(), close: () => void task.destroy() };
}
