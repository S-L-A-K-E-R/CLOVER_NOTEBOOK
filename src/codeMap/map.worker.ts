import type { Doc } from "../model";
import { analyze } from "./analyze";

// Parsing large or unfinished documents must not block editing or a live run.
self.onmessage = ({ data }: MessageEvent<Doc[]>) => {
  try {
    self.postMessage(analyze(data));
  } catch (error) {
    self.postMessage({
      error:
        error instanceof RangeError
          ? "Code is too deeply nested to map. Try a smaller document."
          : (error as Error).message,
    });
  }
};
