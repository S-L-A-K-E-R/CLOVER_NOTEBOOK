import { execute, supportsJSPI } from "./execute.ts";
import type { Answer, Event, Execute } from "./protocol.ts";
import type { DebugCommand } from "./debugger/protocol.ts";
import { explainCrash } from "./crash.ts";
import { ProgramMistake } from "./mistakes.ts";
import { textFont } from "./graphics.ts";
import { t } from "../i18n/translate.ts";
const send = (event: Event) => self.postMessage(event);
// Same font as the Graphics panel. Old browsers fall back to an estimate.
let ruler: OffscreenCanvasRenderingContext2D | null | undefined;
function measureText(text: string, size: number) {
  ruler ??= new OffscreenCanvas(1, 1).getContext("2d");
  if (!ruler) throw Error(t("This browser cannot measure text."));
  ruler.font = textFont(size);
  return ruler.measureText(text).width;
}
self.onmessage = async ({ data: job }: MessageEvent<Execute>) => {
  // The question that waits for an answer, and who hears everything else.
  let asked: { type: string; resolve: (answer: Answer) => void } | undefined;
  let hear: ((command: DebugCommand) => void) | undefined;
  self.onmessage = ({ data }: MessageEvent<Answer>) => {
    if (data.debug && asked?.type !== "stopped") return hear?.(data.debug);
    const { resolve } = asked ?? {};
    asked = undefined;
    resolve?.(data);
  };
  try {
    await execute(job, {
      send,
      async: supportsJSPI,
      measureText:
        typeof OffscreenCanvas === "undefined" ? undefined : measureText,
      listen: (next) => {
        hear = next;
      },
      exchange(event) {
        if (supportsJSPI)
          return new Promise<Answer>((resolve) => {
            asked = { type: event.type, resolve };
            send(event);
          });
        // Only a dedicated worker blocks. No stdin or source is sent to a server.
        if (!job.bridge)
          throw Error(
            t(
              "Interactive input needs JSPI or a service worker. Refresh on HTTPS and try again.",
            ),
          );
        const ticket = crypto.randomUUID();
        send({ ...event, ticket });
        const xhr = new XMLHttpRequest();
        xhr.open("GET", job.bridge + ticket, false);
        xhr.send();
        if (xhr.status !== 200)
          throw Error(
            t("Input bridge disconnected. Refresh the page to retry."),
          );
        return JSON.parse(xhr.responseText) as Answer;
      },
    });
  } catch (e) {
    if (e instanceof ProgramMistake)
      send({ type: "failed", message: e.message, problems: e.problems });
    else send({ type: "failed", message: explainCrash(e, !!job.notebook) });
  }
};
