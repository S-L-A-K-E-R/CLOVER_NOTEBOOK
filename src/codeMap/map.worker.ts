import type { Doc } from "../model";
import { analyze } from "./analyze";
import { readProgram } from "../visual/read";

export type EditRequest = { source: string; cell: boolean };

// Parsing large or unfinished documents must not block editing or a live run.
self.onmessage = ({ data }: MessageEvent<Doc[] | EditRequest>) => {
  try {
    self.postMessage(
      Array.isArray(data) ? analyze(data) : readProgram(data.source, data.cell),
    );
  } catch (error) {
    self.postMessage({
      error:
        error instanceof RangeError
          ? "The code is too deeply nested. Try a smaller document."
          : (error as Error).message,
    });
  }
};
