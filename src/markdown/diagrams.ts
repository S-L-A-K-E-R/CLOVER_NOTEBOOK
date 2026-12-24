import type { DiagramRequest, Drawing } from "./diagram.worker.ts";
import { t, translateMessage } from "../i18n/translate.ts";

// Shows Mermaid diagrams as images: an image can't run scripts, follow links or
// load anything from another site, whatever its file asks for.

// Includes the download on the first use.
const patience = 30_000;

// Drawings of the last diagrams, for coming back to a file.
const drawn = new Map<string, Drawing>();
const remembered = 100;

function remember(key: string, drawing: Drawing) {
  drawn.delete(key);
  drawn.set(key, drawing);
  if (drawn.size > remembered) drawn.delete(drawn.keys().next().value!);
}

function draw(worker: Worker, request: DiagramRequest) {
  let timer: ReturnType<typeof setTimeout>;
  return new Promise<Drawing>((resolve) => {
    const fail = (error: string) => resolve({ error, mistake: false });
    timer = setTimeout(
      () => fail(t("It took too long, so Clover stopped.")),
      patience,
    );
    worker.onmessage = ({ data }: MessageEvent<Drawing>) => resolve(data);
    worker.onerror = () =>
      fail(t("Check your connection, then close the file and open it again."));
    worker.postMessage(request);
  }).finally(() => clearTimeout(timer));
}

function show(diagram: Element, drawing: Drawing) {
  diagram.removeAttribute("aria-busy");
  if ("svg" in drawing) {
    const image = document.createElement("img");
    image.src =
      "data:image/svg+xml;charset=utf-8," + encodeURIComponent(drawing.svg);
    const title = /<title[^>]*>([^<]*)/.exec(drawing.svg)?.[1];
    image.alt = title ? t("Diagram: {title}", { title }) : t("Diagram");
    // In rem, so that it grows with the text around it.
    image.style.setProperty("--width", `${drawing.width / 16}rem`);
    const box = document.createElement("div");
    box.className = "drawing";
    box.append(image);
    diagram.prepend(box);
    return;
  }
  diagram.classList.add("failed");
  const message = document.createElement("div");
  message.className = "diagram-error";
  message.textContent = drawing.mistake
    ? t("This diagram has a mistake:")
    : t("Clover could not draw this diagram:");
  const details = document.createElement("pre");
  details.textContent = translateMessage(drawing.error);
  message.append(details);
  diagram.prepend(message);
}

/** Resolves once every diagram shows its drawing or what is wrong with it. */
export async function drawDiagrams(
  diagrams: Iterable<Element>,
  dark: boolean,
  signal: AbortSignal,
) {
  const waiting: { diagram: Element; request: DiagramRequest; key: string }[] =
    [];
  for (const diagram of diagrams) {
    const source = diagram.querySelector("pre")?.textContent ?? "";
    const key = `${dark} ${source}`;
    const known = drawn.get(key);
    if (known) show(diagram, known);
    else {
      diagram.setAttribute("aria-busy", "true");
      waiting.push({ diagram, request: { source, dark }, key });
    }
  }
  if (waiting.length) await drawAll(waiting, signal);
}

async function drawAll(
  waiting: { diagram: Element; request: DiagramRequest; key: string }[],
  signal: AbortSignal,
) {
  let worker: Worker | undefined;
  const stop = () => {
    worker?.terminate();
    worker = undefined;
  };
  signal.addEventListener("abort", stop);
  for (const { diagram, request, key } of waiting) {
    worker ??= new Worker(new URL("./diagram.worker.ts", import.meta.url), {
      type: "module",
    });
    const drawing = await draw(worker, request);
    if (signal.aborted) return;
    show(diagram, drawing);
    if ("svg" in drawing || drawing.mistake) remember(key, drawing);
    // It may still be busy, or may never have started.
    else stop();
  }
  stop();
}
