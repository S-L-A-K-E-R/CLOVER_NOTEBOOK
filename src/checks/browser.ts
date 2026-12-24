// Runs the library checks with the same compiler and program workers as Run.
// It uses its own compiler, so a check never disturbs an open session.
import { defaults, type Settings } from "../model.ts";
import type { Language } from "../language.ts";
import type { Build, Compiled, Event, Execute } from "../runtime/protocol.ts";
import { checkFiles } from "./plan.ts";
import { checkLibrary, type Machine, type Result } from "./run.ts";

const sources = import.meta.glob<string>(["./c/*", "./c23/*", "./cpp/**/*"], {
  query: "?raw",
  import: "default",
});
const load = (path: string) => {
  const read = sources["./" + path];
  if (!read) throw Error(`There is no check for ${path}.`);
  return read();
};

// A check normally takes milliseconds. Silence for this long means it hangs.
const programTimeout = 10_000;

function browserMachine(
  signal: AbortSignal,
  loading: (percent: number) => void,
  c23: boolean,
): Machine {
  const settings: Settings = {
    ...defaults,
    strictness: "relaxed",
    standard: c23 ? "c23" : defaults.standard,
  };
  const compiler = new Worker(
    new URL("../runtime/compiler.worker.ts", import.meta.url),
    { type: "module" },
  );
  signal.addEventListener("abort", () => compiler.terminate());

  return {
    compile: (code, files, language, cppStandard) =>
      new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
        compiler.onerror = (e) =>
          reject(Error(e.message || "The compiler could not start."));
        compiler.onmessage = ({ data }: MessageEvent<Compiled>) => {
          if (data.type === "loading") loading(data.percent);
          else if (data.type === "compiled") resolve(data);
          else if (data.type === "failed") reject(Error(data.message));
        };
        compiler.postMessage({
          base: new URL("./toolchain/", document.baseURI).href,
          fileName: language === "c++" ? "check.cpp" : "check.c",
          code,
          files,
          settings: cppStandard ? { ...settings, cppStandard } : settings,
        } satisfies Build);
      }),

    execute: (bytes, args, receive) =>
      new Promise((resolve, reject) => {
        const worker = new Worker(
          new URL("../runtime/run.worker.ts", import.meta.url),
          { type: "module" },
        );
        let timer = 0;
        const stop = () => {
          clearTimeout(timer);
          worker.terminate();
          signal.removeEventListener("abort", abort);
        };
        const abort = () => {
          stop();
          reject(signal.reason);
        };
        const end = (event: Event) => {
          stop();
          receive(event, () => {});
          resolve();
        };
        const wait = () => {
          clearTimeout(timer);
          timer = window.setTimeout(
            () => end({ type: "failed", message: "It did not finish." }),
            programTimeout,
          );
        };
        signal.addEventListener("abort", abort);
        worker.onerror = (e) => end({ type: "failed", message: e.message });
        worker.onmessage = ({ data }: MessageEvent<Event>) => {
          if (data.type === "exit" || data.type === "failed") return end(data);
          wait();
          receive(data, (answer) => {
            const ticket = "ticket" in data ? data.ticket : undefined;
            if (ticket)
              navigator.serviceWorker.controller?.postMessage({
                ticket,
                answer,
              });
            else worker.postMessage(answer);
          });
        };
        wait();
        worker.postMessage({
          fileName: "check.c",
          bytes,
          args,
          files: [],
          bridge: navigator.serviceWorker?.controller
            ? new URL("./__clover_input__/", document.baseURI).href
            : "",
        } satisfies Execute);
      }),
  };
}

export async function checkLibraries(
  headers: string[],
  signal: AbortSignal,
  progress: {
    loading: (percent: number) => void;
    start: (header: string) => void;
    done: (header: string, results: Result[]) => void;
  },
  language: Language,
  c23: boolean,
) {
  const ended = new AbortController();
  const machine = browserMachine(
    AbortSignal.any([signal, ended.signal]),
    progress.loading,
    c23,
  );
  try {
    const support = {
      header: await load("c/check.h"),
      main: await load("c/main.c"),
    };
    for (const header of headers) {
      signal.throwIfAborted();
      progress.start(header);
      const results: Result[] = [];
      for (const path of checkFiles(header, language, sources, c23))
        results.push(
          ...(await checkLibrary(
            header,
            await load(path),
            support,
            machine,
            language,
            c23,
          )),
        );
      progress.done(header, results);
    }
  } finally {
    ended.abort();
  }
}
