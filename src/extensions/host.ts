import sandbox from "./sandbox.html?raw";
import type { Kind } from "../model";
import { t } from "../i18n/translate.ts";

export type Extension = { name: string; source: string };
export type Context = {
  fileName: string;
  cell: { index: number; kind: Kind } | null;
  source: string;
  selection: string;
  from: number;
  to: number;
};
export type Result = { message?: string; insert?: string };

export function runExtension(
  extension: Extension,
  context: Context,
  signal: AbortSignal,
): Promise<Result> {
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.sandbox.add("allow-scripts");
  frame.srcdoc = sandbox;
  const { port1, port2 } = new MessageChannel();
  let timeout: number;
  let abort: () => void;
  const result = new Promise<Result>((resolve, reject) => {
    abort = () => reject(Error(t("Extension stopped.")));
    signal.addEventListener("abort", abort, { once: true });
    timeout = window.setTimeout(
      () => reject(Error(t("Extension timed out after 3 seconds."))),
      3000,
    );
    frame.onload = () => {
      frame.contentWindow!.postMessage(
        { source: extension.source, context },
        "*",
        [port2],
      );
    };
    port1.onmessage = ({ data }) => {
      const { message, insert, error } = data ?? {};
      if (typeof error === "string") return reject(Error(error.slice(0, 500)));
      if (
        (message !== undefined &&
          (typeof message !== "string" || message.length > 4096)) ||
        (insert !== undefined &&
          (typeof insert !== "string" || !insert || insert.length > 65536)) ||
        (!message && !insert)
      )
        return reject(Error(t("Return a short message or text to insert.")));
      resolve({ message, insert });
    };
    document.body.append(frame);
  });
  return result.finally(() => {
    signal.removeEventListener("abort", abort);
    clearTimeout(timeout);
    port1.close();
    frame.remove();
  });
}
