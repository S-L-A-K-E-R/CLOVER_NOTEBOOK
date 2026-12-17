import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  argv,
  emptyOutput,
  stale,
  type Doc,
  type Output,
  type Settings,
  type Workspace,
} from "../model";
import type { Problem } from "../notebook";
import { notebookSource } from "../notebook";
import { download } from "../ui/common";
import {
  err,
  type Build,
  type Compiled,
  type Event,
  type Answer,
  type Controls,
  type Frame,
} from "./protocol";

export type Panel = "Terminal" | "Problems" | "Plot" | "Graphics" | "Files";
export type Entry = {
  kind: "cmd" | "info" | "error" | "out" | "ok" | "in";
  text: string;
};
type Phase = "Idle" | "Loading" | "Compiling" | "Running" | "Waiting for input";
type Update = Dispatch<SetStateAction<Workspace>>;
export function useRunner(
  workspace: Workspace,
  setWorkspace: Update,
  s: Settings,
  notify: (message: string) => void,
) {
  const [phase, setPhase] = useState<Phase>("Idle"),
    [percent, setPercent] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [log, setLog] = useState<Entry[]>([]),
    [problems, setProblems] = useState<Problem[]>([]);
  const [owner, setOwner] = useState(""),
    [focus, setFocus] = useState(-1),
    [plots, setPlots] = useState<Output["series"]>([]);
  const [frame, setFrame] = useState<Frame | null>(null),
    [artifacts, setFiles] = useState<{ name: string; data: Uint8Array }[]>([]);
  const [ready, setReady] = useState(false);
  const pendingLimit = useRef(s.limit);
  const controls = useRef<Controls>({ x: 0, y: 0, keys: [], buttons: 0 });
  const compiler = useRef<Worker | null>(null),
    executor = useRef<Worker | null>(null);
  const timeout = useRef(0),
    running = useRef(false),
    ticket = useRef<string | undefined>(undefined);
  const show = (p: Panel) => setPanel(p);
  const busy = phase !== "Idle";
  function append(text: string, kind: Entry["kind"] = "out") {
    setLog((prev) => {
      const last = prev.at(-1);
      const next =
        last && kind === last.kind && kind === "out"
          ? [
              ...prev.slice(0, -1),
              { kind, text: (last.text + text).slice(-524288) },
            ]
          : [...prev, { kind, text }];
      return next.slice(-1500);
    });
  }
  function finish() {
    clearTimeout(timeout.current);
    executor.current?.terminate();
    executor.current = null;
    running.current = false;
    setPhase("Idle");
    setFocus(-1);
    ticket.current = undefined;
  }
  function stop(reason = "Stopped") {
    if (!running.current) return;
    if (!executor.current) {
      compiler.current?.terminate();
      compiler.current = null;
      setReady(false);
    }
    append(reason, "error");
    notify(reason);
    finish();
  }
  function arm(limit: number) {
    clearTimeout(timeout.current);
    if (limit)
      timeout.current = window.setTimeout(
        () => stop(`Time limit reached (${limit}s)`),
        limit * 1000,
      );
  }
  useEffect(
    () => () => {
      clearTimeout(timeout.current);
      compiler.current?.terminate();
      executor.current?.terminate();
    },
    [],
  );
  function answer(value: Answer, id?: string) {
    if (id)
      navigator.serviceWorker.controller?.postMessage({
        ticket: id,
        answer: value,
      });
    else executor.current?.postMessage(value);
  }
  function input(line: string | null) {
    if (phase !== "Waiting for input") return;
    append(line === null ? "^D\n" : line + "\n", "in");
    answer({ input: line }, ticket.current);
    ticket.current = undefined;
    setPhase("Running");
    arm(pendingLimit.current);
  }
  function run(
    file: Doc,
    through?: number,
    action: "run" | "check" | "wasm" = "run",
  ) {
    if (running.current) return;
    const notebook = file.cells;
    if (!notebook && !file.name.endsWith(".c"))
      return notify("Open a .c file or a notebook to run.");
    const end = through ?? (notebook?.length ?? 0) - 1;
    if (
      notebook &&
      !notebook.slice(0, end + 1).some((c) => c.kind !== "markdown")
    )
      return notify("Add a code cell to run this notebook.");
    let args;
    try {
      args = argv(s.args);
    } catch (e) {
      notify(err(e));
      return;
    }
    const runArgs = args;
    running.current = true;
    pendingLimit.current = s.limit;
    setOwner(file.id);
    setProblems([]);
    setPercent(0);
    if (s.clear) setLog([]);
    if (action === "run") {
      setPlots([]);
      setFrame(null);
      setFiles([]);
    }
    const runningName =
      file.name + (through == null ? "" : " · through cell " + (through + 1));
    append(
      `${action === "run" ? "Run" : action === "check" ? "Build" : "Export"} ${runningName}`,
      "cmd",
    );
    if ((!notebook && s.reveal === "On run") || action !== "run")
      show("Terminal");
    const fileName = notebook ? "notebook.c" : file.name;
    const source = notebook ? notebookSource(notebook, end) : file.source;
    const siblings = workspace.files.filter(
      (f) => f.id !== file.id && !f.cells,
    );
    const files = siblings
      .filter(
        (f) =>
          f.name.endsWith(".h") ||
          (!notebook && s.project && f.name.endsWith(".c")),
      )
      .map((f) => ({ path: f.name, content: f.source }));
    const build: Build = {
      base: new URL("./toolchain/", document.baseURI).href,
      settings: s,
      code: source,
      fileName,
      files,
    };
    setPhase(ready ? "Compiling" : "Loading");
    arm(120);
    const update = (outputs: Map<number, Output>, preserve = false) => {
      const result = new Map(
        [...outputs].map(([n, out]) => [n, { ...out }] as const),
      );
      if (!notebook) return;
      setWorkspace((w) => ({
        ...w,
        files: w.files.map((f) => {
          if (f.id !== file.id || !f.cells) return f;
          const cells = f.cells;
          const changed =
            cells.length <= end ||
            cells.some(
              (c, i) =>
                i <= end &&
                (c.source !== notebook[i]?.source ||
                  c.id !== notebook[i]?.id ||
                  c.kind !== notebook[i]?.kind),
            );
          if (changed) return f;
          return {
            ...f,
            cells: stale(
              cells.map((c, i) =>
                i <= end
                  ? {
                      ...c,
                      output:
                        result.get(i) ?? (preserve ? c.output : undefined),
                    }
                  : c,
              ),
              end + 1,
            ),
          };
        }),
      }));
    };
    const fail = (message: string) => {
      append(message, "error");
      notify(message.slice(0, 130));
      if (s.reveal !== "Manual") show("Terminal");
      finish();
    };
    const launch = (bytes: Uint8Array<ArrayBuffer>) => {
      setPhase("Running");
      arm(pendingLimit.current);
      const outputs = new Map<number, Output>();
      let index = -1,
        hasFrame = false;
      update(outputs);
      const worker = (executor.current = new Worker(
        new URL("./run.worker.ts", import.meta.url),
        { type: "module" },
      ));
      worker.onerror = (e) => fail(e.message || "Program worker failed.");
      worker.onmessage = ({ data: e }: MessageEvent<Event>) => {
        if (worker !== executor.current) return;
        const out = outputs.get(index);
        switch (e.type) {
          case "cell":
            index = e.index;
            setFocus(index);
            if (notebook?.[index]?.kind === "code")
              outputs.set(index, emptyOutput());
            break;
          case "output":
            append(e.text, e.stderr ? "error" : "out");
            if (out) {
              out.text += e.text;
              if (e.stderr) out.error = true;
            }
            break;
          case "series":
            if (out) out.series = e.series;
            else {
              setPlots(e.series);
              show("Plot");
            }
            break;
          case "input":
            clearTimeout(timeout.current);
            ticket.current = e.ticket;
            setPhase("Waiting for input");
            update(outputs);
            if (s.reveal !== "Manual") show("Terminal");
            break;
          case "frame":
            setFrame(e);
            if (!hasFrame) {
              show("Graphics");
              hasFrame = true;
            }
            answer({ controls: controls.current }, e.ticket);
            break;
          case "exit":
            update(outputs);
            setFiles(e.files);
            append(
              `Process exited with code ${e.code}`,
              e.code === 0 ? "ok" : "error",
            );
            if (e.code !== 0) {
              if (s.reveal !== "Manual") show("Terminal");
              notify(`Exited with code ${e.code}`);
            }
            if (e.files.length)
              notify(`${e.files.length} file(s) available in the Files panel`);
            finish();
            break;
          case "failed":
            if (out) {
              out.error = true;
              out.text += "\n" + e.message;
            }
            update(outputs);
            fail(e.message);
            break;
        }
      };
      const bridge = navigator.serviceWorker?.controller
        ? new URL("./__clover_input__/", document.baseURI).href
        : "";
      worker.postMessage(
        {
          bytes,
          fileName,
          args: runArgs,
          files: siblings.map((f) => ({ path: f.name, content: f.source })),
          bridge,
        },
        [bytes.buffer],
      );
    };
    const c = (compiler.current ??= new Worker(
      new URL("./compiler.worker.ts", import.meta.url),
      { type: "module" },
    ));
    c.onerror = (e) => {
      c.terminate();
      compiler.current = null;
      setReady(false);
      fail(e.message || "Could not load Clang.");
    };
    c.onmessage = ({ data: e }: MessageEvent<Compiled>) => {
      if (c !== compiler.current || !running.current) return;
      if (e.type === "loading") {
        setPercent(e.percent);
        return;
      }
      if (e.type === "compiling") {
        setPhase("Compiling");
        setReady(true);
        return;
      }
      if (e.type === "failed") {
        setReady(false);
        fail(e.message);
        return;
      }
      setProblems(e.problems);
      if (e.text) append(e.text, e.bytes ? "info" : "error");
      if (!e.bytes) {
        const issue = e.problems.find((p) => p.severity === "error");
        if (notebook && issue) {
          const i = Number(issue.file.match(/^cell-(\d+)\.c$/)?.[1]) - 1;
          if (notebook[i])
            update(
              new Map([[i, { ...emptyOutput(), error: true, text: e.text }]]),
              true,
            );
        }
        if (s.reveal !== "Manual")
          show(e.problems.length ? "Problems" : "Terminal");
        notify(issue?.message || "Build failed. See terminal.");
        finish();
      } else if (action !== "run") {
        if (action === "wasm")
          download(file.name.replace(/\.[^.]+$/, ".wasm"), e.bytes);
        append("Build succeeded", "ok");
        finish();
      } else launch(e.bytes);
    };
    c.postMessage(build);
  }
  const status = phase === "Loading" ? `Loading Clang · ${percent}%` : phase;
  return {
    panel,
    setPanel,
    show,
    busy,
    phase,
    status,
    log,
    problems,
    owner,
    focus,
    plots,
    frame,
    artifacts,
    controls,
    input,
    run,
    stop,
    clear: () => setLog([]),
    clearProblems: () => setProblems([]),
    ready,
    append,
  };
}
export type Runner = ReturnType<typeof useRunner>;
