import {
  actions,
  cellLabel,
  resolveAction,
  alternativeTargets,
  type Action,
  type LastAction,
} from "./repeat";
import { useWatches } from "./useWatches";
import { unpack, watchSource } from "./watch";
import { profileSource, type Profile } from "./profiler";
import { coverSource, coverageLines, type Coverage } from "./coverage";
import {
  automaticLinks,
  explainLinks,
  type LinkReport,
  type NeededFile,
} from "../editor/linker";
import { explainFormats } from "../editor/format";
import { liveCheck, type LiveCheck } from "../editor/liveCheck";
import type { Look } from "../editor/clangSymbols";
import { completionSource } from "../editor/completion";
import { instrument } from "./instrument";
import { playback, type Playback } from "./recording";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  argv,
  emptyOutput,
  staleCell,
  type Doc,
  type ExecutionMode,
  type Output,
  type Settings,
  type Workspace,
  allFolders,
} from "../model";
import type { Chart } from "../charts";
import type { Picture, Sound } from "../media";
import { fileBytes } from "../contents";
import {
  isHeader,
  isSource,
  languageNames,
  languageOf,
  type Language,
} from "../language";
import { basename } from "../paths";
import { isRunnable, programPath, inLanguage } from "../workspace";
import type { NoticeKind, Notify } from "../notice";
import {
  cellIndex,
  explainCells,
  planNotebook,
  prefixEnd,
  type Problem,
  type Step,
} from "../notebook";
import { download } from "../ui/common";
import { projectOptions } from "../project/projectOptions";
import type { UserLibrary } from "../userLibraries/library";
import { librariesFor, trialName, trialProgram } from "../userLibraries/use";
import { explainMissingHeaders } from "../userLibraries/missing";
import type { Paste } from "./paste";
import type { DebugCommand, DebugStart, Stopped } from "./debugger/protocol";
import {
  err,
  type Build,
  type Compiled,
  type CompletionQuery,
  type Event,
  type Answer,
  type Controls,
  type Frame,
  type Trace,
  type TrialBuild,
  type Looked,
  type CheckQuery,
  type LookQuery,
} from "./protocol";
import { msg, plural, t, translateMessage } from "../i18n/translate.ts";

export type Panel =
  | "Terminal"
  | "Problems"
  | "Plot"
  | "Pictures"
  | "Sounds"
  | "Graphics"
  | "Files"
  | "Visualizer"
  | "Coverage"
  | "Profiler";
export type Entry = {
  kind: "cmd" | "info" | "error" | "out" | "ok" | "in";
  text: string;
};
export type WantedRun = [file: Doc, selected?: number, action?: Action];
type Phase =
  "Idle" | "Loading" | "Compiling" | "Running" | "Paused" | "Waiting for input";
/** A program in the debugger. */
export type Debugging = {
  // The text of each file when it was built, by path.
  sources: Map<string, string>;
  // Missing while the program runs.
  stopped?: Stopped;
};
type Update = Dispatch<SetStateAction<Workspace>>;
type Session = { steps: Step[]; traces: Trace[]; language: Language };
const phases: Record<Exclude<Phase, "Loading">, string> = {
  Idle: msg("Idle"),
  Compiling: msg("Compiling"),
  Running: msg("Running"),
  Paused: msg("Paused"),
  "Waiting for input": msg("Waiting for input"),
};

const inUserLanguage = (problems: Problem[]) =>
  problems.map((problem) => ({
    ...problem,
    message: translateMessage(problem.message),
  }));

export function useRunner(
  workspace: Workspace,
  setWorkspace: Update,
  s: Settings,
  notify: Notify,
  // Those that the user added.
  libraries: UserLibrary[],
  // Asked before untrusted code would run, with what the user wanted to run.
  askTrust: (wanted: WantedRun) => void,
  // What the debugger starts with.
  debugStart: () => DebugStart,
) {
  // Object spread preserves this runner's marker across stale edits.
  // Structured clones, exports and a fresh runner all start a new session.
  const [delivered] = useState(() => Symbol("output from this runner"));
  const watches = useWatches(workspace.active, workspace.files);
  const [phase, setPhase] = useState<Phase>("Idle"),
    [percent, setPercent] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [log, setLog] = useState<Entry[]>([]),
    [problems, setProblems] = useState<Problem[]>([]);
  const [last, remember] = useState<LastAction>(),
    [focus, setFocus] = useState(""),
    [plots, setPlots] = useState<Output["series"]>([]);
  const [charts, setCharts] = useState<Chart[]>([]),
    [pictures, setPictures] = useState<Picture[]>([]),
    [sounds, setSounds] = useState<Sound[]>([]);
  // Sounds of notebook cells, by cell. They are too large for the workspace,
  // so like sessions they last until the page closes.
  const [cellSounds, setCellSounds] = useState(new Map<string, Sound[]>());
  const [frame, setFrame] = useState<Frame | null>(null),
    [artifacts, setFiles] = useState<{ name: string; data: Uint8Array }[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [profile, setProfile] = useState<Profile>();
  const [coverage, setCoverage] = useState<Coverage>();
  const [visualization, setVisualization] = useState<Playback>();
  const [ready, setReady] = useState(false);
  const [debugging, setDebugging] = useState<Debugging>();
  const [linkReport, setLinkReport] = useState<LinkReport>();
  const [selection, selectSources] = useState<{
    target: string;
    extra: string[];
  }>();
  const sources = useMemo(
    () => workspace.files.filter((f) => !f.cells && isRunnable(f)),
    [workspace.files],
  );
  useEffect(() => selectSources(undefined), [s.project]);
  // The files Run found for each program, so that the next build starts with
  // them instead of failing first.
  const neededFiles = useRef(new Map<string, NeededFile[]>());
  useEffect(() => {
    if (selection && !sources.some((f) => f.id === selection.target))
      selectSources(undefined);
  }, [selection, sources]);
  // Sessions outlive editor tab switches, but never enter autosave or exports.
  const [sessions, setSessions] = useState(new Map<string, Session>());
  useEffect(() => {
    // A notebook that got the other language with its name starts over.
    const kept = [...sessions].filter(([id, { language }]) =>
      workspace.files.some(
        (file) => file.id === id && languageOf(file) === language,
      ),
    );
    if (kept.length < sessions.size) setSessions(new Map(kept));
  }, [workspace.files, sessions]);
  const revision = useRef(0);
  const pendingLimit = useRef(s.limit);
  const controls = useRef<Controls>({ x: 0, y: 0, keys: [], buttons: 0 });
  const compiler = useRef<Worker | null>(null),
    executor = useRef<Worker | null>(null);
  // Queue only confirmed, complete lines for this worker. Each WASI read
  // request still receives a single answer and its own notebook observation.
  const queued = useRef<{ lines: string[]; next: number } | undefined>(
    undefined,
  );
  const draft = useRef("");
  const timeout = useRef(0),
    running = useRef(false),
    ticket = useRef<string | undefined>(undefined);
  const show = (p: Panel) => setPanel(p);
  const busy = phase !== "Idle";
  function getCompiler() {
    return (compiler.current ??= new Worker(
      new URL("./compiler.worker.ts", import.meta.url),
      { type: "module" },
    ));
  }
  const base = () => new URL("./toolchain/", document.baseURI).href;
  // Adds what the project sets, and the libraries that the program includes.
  const inProject = (build: Build): Build => {
    const { include, defines } = projectOptions(
      workspace.files,
      build.fileName,
    );
    return {
      ...build,
      include,
      defines,
      libraries: librariesFor(
        libraries,
        [...build.files, { path: build.fileName, content: build.code }],
        [build.fileName, ...build.files.map((f) => f.path).filter(isSource)],
        include,
      ),
    };
  };
  // Compiles a library without running anything. Returns the errors, or nothing if
  // the compiler was stopped meanwhile.
  function tryLibrary(library: UserLibrary) {
    const { port1, port2 } = new MessageChannel();
    const query: TrialBuild = {
      base: base(),
      settings: { ...s, strictness: "relaxed" },
      code: trialProgram(library),
      fileName: trialName(library),
      files: [],
      libraries: librariesFor(
        // This one first, whatever headers the others have.
        [library, ...libraries.filter((other) => other !== library)],
        [{ path: trialName(library), content: trialProgram(library) }],
        [trialName(library)],
      ),
      trial: { reply: port2 },
    };
    return new Promise<string | undefined>((resolve) => {
      const timer = window.setTimeout(() => finish(undefined), 120_000);
      function finish(errors?: string) {
        clearTimeout(timer);
        port1.close();
        resolve(errors);
      }
      port1.onmessage = ({ data }: MessageEvent<Compiled>) => {
        if (data.type === "failed") finish(translateMessage(data.message));
        else if (data.type === "compiled")
          finish(data.bytes ? "" : data.text || t("It does not compile."));
      };
      getCompiler().postMessage(query, [port2]);
    });
  }
  async function complete(
    file: Doc,
    index: number,
    source: string,
    offset: number,
    kind: CompletionQuery["completion"]["kind"] = "names",
  ): Promise<string> {
    if (running.current) return "";
    try {
      const { code, line, column } = completionSource(
        file,
        index,
        source,
        offset,
        sessions.get(file.id)?.steps,
      );
      const worker = getCompiler();
      const { port1, port2 } = new MessageChannel();
      const program = inProject({
        base: base(),
        settings: s,
        code,
        fileName: programPath(file),
        files: workspace.files
          .filter((f) => f.id !== file.id && isHeader(f.name))
          .map((f) => ({ path: f.name, content: f.source })),
      });
      const query: CompletionQuery = {
        ...program,
        completion: {
          line,
          column,
          language: languageOf(file, workspace.files),
          kind,
          reply: port2,
        },
      };
      return await new Promise<string>((resolve) => {
        const timer = window.setTimeout(() => finish(""), 15000);
        function finish(text: string) {
          clearTimeout(timer);
          port1.close();
          resolve(text);
        }
        port1.onmessage = (e) => finish(e.data);
        worker.postMessage(query, [port2]);
      });
    } catch {
      return "";
    }
  }
  // The mistakes in a file, or in the program that a header belongs to. Returns
  // nothing if something more important came first.
  async function check(file: Doc): Promise<Problem[] | undefined> {
    if (running.current) return;
    let program: LiveCheck | undefined;
    try {
      program = liveCheck(file, workspace.files, sessions.get(file.id)?.steps);
    } catch {
      return;
    }
    if (!program) return [];
    const { root, code, fileName, language, alone, place } = program;
    const { port1, port2 } = new MessageChannel();
    const query: CheckQuery = {
      ...inProject({
        base: base(),
        settings: s,
        code,
        fileName,
        notebook: !!root.cells,
        files: workspace.files
          .filter(
            (f) =>
              f.id !== root.id &&
              (isHeader(f.name) || (s.project && isSource(f.name))),
          )
          .map((f) => ({ path: f.name, content: f.source })),
      }),
      check: { language, header: alone, reply: port2 },
    };
    getCompiler().postMessage(query, [port2]);
    const found = await new Promise<Problem[] | undefined>((resolve) => {
      const timer = window.setTimeout(() => finish(), 120_000);
      function finish(problems?: Problem[]) {
        clearTimeout(timer);
        port1.close();
        resolve(problems);
      }
      port1.onmessage = ({ data }) => finish(data || undefined);
    });
    return found && explained(place(found), root);
  }
  const explained = (problems: Problem[], root: Doc) =>
    explainMissingHeaders(
      explainCells(explainFormats(problems, root, workspace.files)),
      workspace,
    );
  async function understand({ language, only, ...program }: Look) {
    if (running.current) throw Error(t("Wait for the current run to finish."));
    const { port1, port2 } = new MessageChannel();
    const query: LookQuery = {
      ...inProject({ base: base(), settings: s, ...program }),
      look: { language, only, reply: port2 },
    };
    getCompiler().postMessage(query, [port2]);
    return new Promise<string>((resolve, reject) => {
      const timer = window.setTimeout(
        () => finish({ error: t("The compiler did not answer. Try again.") }),
        60_000,
      );
      function finish(answer: Looked) {
        clearTimeout(timer);
        port1.close();
        if ("text" in answer) resolve(answer.text);
        else reject(Error(translateMessage(answer.error)));
      }
      port1.onmessage = ({ data }: MessageEvent<Looked>) => finish(data);
    });
  }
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
    queued.current = undefined;
    draft.current = "";
    clearTimeout(timeout.current);
    executor.current?.terminate();
    executor.current = null;
    running.current = false;
    setPhase("Idle");
    setFocus("");
    setDebugging(undefined);
    ticket.current = undefined;
  }
  function stop(reason = t("Stopped"), kind: NoticeKind = "hint") {
    if (!running.current) return;
    if (!executor.current) {
      compiler.current?.terminate();
      compiler.current = null;
      setReady(false);
    }
    append(reason, "error");
    notify(reason, kind);
    finish();
  }
  function arm(limit: number) {
    clearTimeout(timeout.current);
    if (limit)
      timeout.current = window.setTimeout(
        () => stop(t("Time limit reached ({limit}s)", { limit }), "error"),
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
  /** Tells the program in the debugger what to do or to show. */
  function debug(command: DebugCommand) {
    if (!debugging) return;
    if (command.go) {
      setDebugging({ ...debugging, stopped: undefined });
      setPhase("Running");
      arm(pendingLimit.current);
    }
    // While the program runs, the ticket belongs to a question of its own.
    if (!debugging.stopped) return answer({ debug: command });
    answer({ debug: command }, ticket.current);
    ticket.current = undefined;
  }
  function sendLine(line: string | null, id?: string) {
    append(line === null ? "^D\n" : line + "\n", "in");
    answer({ input: line }, id);
  }
  function input(line: string | null) {
    if (phase !== "Waiting for input") return;
    draft.current = "";
    sendLine(line, ticket.current);
    ticket.current = undefined;
    setPhase("Running");
    arm(pendingLimit.current);
  }
  function paste(batch: Paste) {
    if (phase !== "Waiting for input" || !batch.lines.length) return;
    if (batch.lines.length > 1)
      queued.current = { lines: batch.lines, next: 1 };
    input(batch.lines[0]);
    draft.current = batch.draft;
  }
  // Adds a sound to a cell, or starts over without one.
  function hearCell(id: string, sound?: Sound) {
    setCellSounds((prev) => {
      if (!sound && !prev.has(id)) return prev;
      const next = new Map(prev);
      if (sound) next.set(id, [...(prev.get(id) ?? []), sound]);
      else next.delete(id);
      return next;
    });
  }
  function forget(id: string) {
    setSessions((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }
  function restart(file: Doc, mode?: ExecutionMode, language?: Language) {
    if (!file.cells || running.current) return;
    forget(file.id);
    watches.clear(file.id);
    setWorkspace((w) => ({
      ...w,
      files: w.files.map((f) =>
        f.id === file.id && f.cells
          ? {
              ...(language ? inLanguage(w, f, language) : f),
              executionMode: mode ?? f.executionMode,
              cells: f.cells.map(staleCell),
            }
          : f,
      ),
    }));
    if (owner === file.id) setProblems([]);
    notify(
      language
        ? t("This notebook is in {language} now. Started a fresh session.", {
            language: languageNames[language],
          })
        : mode
          ? t("Execution mode changed. Started a fresh session.")
          : t("Notebook session restarted"),
    );
  }
  function run(file: Doc, selected?: number, action: Action = "run") {
    if (running.current) return;
    const builtRevision = revision.current;
    const notebook = file.cells;
    if (!isRunnable(file))
      return notify(t("Open a C or C++ file, or a notebook, to run."), "hint");
    // Every way to run something passes here. Building alone runs nothing.
    if (workspace.untrusted && action !== "check" && action !== "wasm")
      return askTrust([file, selected, action]);
    const ordered = file.executionMode === "top-to-bottom";
    // "Run through this cell" is ordered, but Free mode continues from there.
    const livesOn =
      workspace.files.find((f) => f.id === file.id)?.executionMode !==
      "top-to-bottom";
    const chosen = selection?.target === file.id ? selection : undefined;
    if (
      chosen &&
      chosen.extra.some((id) => !sources.some((f) => f.id === id))
    ) {
      show("Problems");
      return notify(
        t(
          "A selected source was removed. Reset the file selection in Problems.",
        ),
        "error",
      );
    }
    if (action === "debug" && notebook)
      return notify(
        t("The debugger works with C and C++ files. A notebook has none yet."),
        "hint",
      );
    const { problem } = projectOptions(workspace.files, file.name);
    if (problem) return notify(problem, "error");
    const session = sessions.get(file.id);
    const visualize = action === "visualize";
    const analyze = visualize || action === "coverage" || action === "profile";
    const fileName = programPath(file);
    let args, planned, instrumented, measured, profiled;
    try {
      args = argv(s.args);
      if (notebook)
        planned = planNotebook(
          notebook,
          selected,
          session?.steps,
          file.executionMode,
          { language: languageOf(file), livesOn },
        );
      if (action === "profile")
        profiled = profileSource(
          planned?.source ?? file.source,
          fileName,
          !!notebook,
        );
      if (action === "coverage")
        measured = coverSource(
          planned?.source ?? file.source,
          fileName,
          !!notebook,
        );
      if (visualize)
        instrumented = instrument(
          planned?.source ?? file.source,
          fileName,
          !!notebook,
        );
    } catch (e) {
      notify(err(e), "error");
      return;
    }
    const timing = profiled,
      measurement = measured,
      trace = instrumented,
      runArgs = args,
      plan = planned,
      previous = plan?.replay ? session!.traces : [];
    const original = plan?.source ?? file.source;
    let watched: ReturnType<typeof watchSource> | undefined;
    if (analyze)
      watches.skip(file.id, t("Analysis runs do not capture variables."));
    if (action === "run" && watches.enabled(file.id)) {
      watches.message(file.id, t("Values refresh after a successful run."));
      try {
        watched = watchSource(original, fileName, !!notebook);
      } catch (error) {
        watches.message(
          file.id,
          t("Capture skipped. {problem}", { problem: err(error) }),
        );
      }
    }
    running.current = true;
    pendingLimit.current = s.limit;
    const target = selected === undefined ? undefined : notebook?.[selected].id;
    remember({ fileId: file.id, action, cellId: target, through: ordered });
    setFocus(ordered ? plan!.steps[0].id : (target ?? ""));
    setProblems([]);
    setLinkReport(undefined);
    setPercent(0);
    if (s.clear) setLog([]);
    if (action === "run" || action === "debug" || analyze) {
      setProfile(undefined);
      setCoverage(undefined);
      setVisualization(undefined);
      if (ordered && !analyze) forget(file.id);
      setPlots([]);
      setCharts([]);
      setPictures([]);
      setSounds([]);
      setFrame(null);
      setFiles([]);
    }
    append(
      [
        t(actions[action]) + " " + file.name,
        ...(selected == null ? [] : [cellLabel(selected, ordered)]),
      ].join(" · "),
      "cmd",
    );
    if (
      (!notebook && s.reveal === "On run") ||
      (action !== "run" && action !== "debug")
    )
      show("Terminal");
    const siblings = workspace.files.filter(
      (f) => f.id !== file.id && !f.cells,
    );
    const others = notebook ? [] : sources.filter((f) => f.id !== file.id);
    const automatic = !notebook && !chosen && !s.project;
    // Drop a file once nothing mentions the symbol it was added for.
    let needed = (neededFiles.current.get(file.id) ?? []).filter(
      ({ id, symbol }) =>
        automatic &&
        workspace.files.some((f) => f.id !== id && f.source.includes(symbol)),
    );
    let remembered = needed.length > 0;
    const linkedFiles = () =>
      others.filter((f) =>
        chosen
          ? chosen.extra.includes(f.id)
          : s.project || needed.some(({ id }) => id === f.id),
      );
    let linked = linkedFiles();
    if (chosen)
      append(
        t("Selected sources · {files}", {
          files: [file, ...linked].map((f) => f.name).join(", "),
        }),
        "info",
      );
    const buildFiles = () =>
      [...siblings.filter((f) => isHeader(f.name)), ...linked].map((f) => ({
        path: f.name,
        content: f.source,
      }));
    let build = inProject({
      base: base(),
      settings: s,
      code:
        watched?.code ??
        timing?.code ??
        measurement?.code ??
        trace?.code ??
        plan?.source ??
        file.source,
      notebook: !!plan,
      fileName,
      files: buildFiles(),
      checked: action === "run" && s.runChecks,
      debug: action === "debug",
    });
    setPhase(ready ? "Compiling" : "Loading");
    arm(120);
    const update = (outputs: Map<number, Output>) => {
      if (analyze || !notebook || !outputs.size) return;
      // Route results by cell identity, even after a reorder or Shift+Enter.
      // An edit in flight must not receive results for an older revision.
      const result = new Map(
        [...outputs].map(([i, out]) => {
          const output = { ...out, [delivered]: true };
          return [notebook[i].id, { cell: notebook[i], output }] as const;
        }),
      );
      setWorkspace((w) => ({
        ...w,
        files: w.files.map((f) => {
          if (f.id !== file.id || !f.cells) return f;
          // A fresh ordered run supersedes every previous result. An edit
          // during execution also invalidates results below the first change.
          const end = ordered
            ? prefixEnd(f.cells, plan!.steps)
            : f.cells.length;
          return {
            ...f,
            cells: f.cells.map((c, i) => {
              const entry = result.get(c.id);
              if (
                entry &&
                i < end &&
                c.kind === entry.cell.kind &&
                c.source === entry.cell.source
              )
                return { ...c, output: entry.output };
              return ordered && action === "run" ? staleCell(c) : c;
            }),
          };
        }),
      }));
    };
    const fail = (message: string) => {
      append(message, "error");
      notify(message.split("\n")[0].slice(0, 130), "error");
      if (s.reveal !== "Manual") show("Terminal");
      finish();
    };
    const launch = (bytes: Uint8Array<ArrayBuffer>) => {
      setPhase("Running");
      arm(pendingLimit.current);
      if (build.debug)
        setDebugging({
          sources: new Map([
            [fileName, build.code],
            ...build.files.map(
              ({ path, content }) => [path, content] as [string, string],
            ),
          ]),
        });
      const outputs = new Map<number, Output>();
      let index = -1,
        hasFrame = false;
      const worker = (executor.current = new Worker(
        new URL("./run.worker.ts", import.meta.url),
        { type: "module" },
      ));
      worker.onerror = (e) => fail(e.message || t("Program worker failed."));
      worker.onmessage = ({ data: e }: MessageEvent<Event>) => {
        if (worker !== executor.current) return;
        const out = outputs.get(index);
        switch (e.type) {
          case "profile":
            if (timing && builtRevision === revision.current) {
              setProfile({
                file,
                rows: timing.sites.map((site, i) => ({
                  ...site,
                  ...e.timings[i],
                })),
                incomplete: e.incomplete,
              });
              show("Profiler");
            }
            break;
          case "coverage":
            if (measurement && builtRevision === revision.current) {
              setCoverage({
                file,
                lines: coverageLines(measurement.sites, e.hits),
              });
              show("Coverage");
            }
            break;
          case "recording":
            if (trace) {
              const view = playback(file, trace, e.data);
              if (view.steps.length) {
                setStepIndex(0);
                setVisualization(view);
                show("Visualizer");
              } else notify(t("No supported functions were called."), "hint");
            }
            break;
          case "cell":
            index = plan!.indices[e.index];
            setFocus(notebook![index].id);
            outputs.set(index, emptyOutput());
            if (!analyze) hearCell(notebook![index].id);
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
          case "charts":
            if (out) out.charts = e.charts;
            else {
              setCharts(e.charts);
              show("Plot");
            }
            break;
          case "picture":
            if (out) out.pictures = [...(out.pictures ?? []), e.picture];
            else {
              setPictures((shown) => [...shown, e.picture]);
              show("Pictures");
            }
            break;
          case "sound":
            if (out) {
              if (!analyze) hearCell(notebook![index].id, e.sound);
            } else {
              setSounds((added) => [...added, e.sound]);
              show("Sounds");
            }
            break;
          case "input":
            if (queued.current) {
              const batch = queued.current;
              sendLine(batch.lines[batch.next++], e.ticket);
              if (batch.next === batch.lines.length) queued.current = undefined;
              break;
            }
            clearTimeout(timeout.current);
            ticket.current = e.ticket;
            setPhase("Waiting for input");
            update(outputs);
            if (analyze || s.reveal !== "Manual") show("Terminal");
            break;
          case "stopped":
            clearTimeout(timeout.current);
            ticket.current = e.ticket;
            setPhase("Paused");
            setDebugging((now) => now && { ...now, stopped: e.stopped });
            break;
          case "frame":
            setFrame(e);
            if (!hasFrame) {
              show("Graphics");
              hasFrame = true;
            }
            answer({ controls: controls.current }, e.ticket);
            // The program has these now, so do not report them twice.
            controls.current.typed = "";
            controls.current.wheel = 0;
            break;
          case "exit":
            if (
              watched &&
              e.code === 0 &&
              (!plan || e.traces) &&
              builtRevision === revision.current
            ) {
              watches.record(
                file.id,
                unpack(watched.variables, e.captures ?? new Map()),
              );
            }
            update(outputs);
            setFiles(e.files);
            append(
              t("Process exited with code {code}", { code: e.code }),
              e.code === 0 ? "ok" : "error",
            );
            if (e.code !== 0) {
              if (s.reveal !== "Manual") show("Terminal");
              notify(t("Exited with code {code}", { code: e.code }), "error");
            } else if (!analyze && plan && e.traces) {
              const next = {
                language: languageOf(file),
                steps: plan.steps,
                traces: [...previous, ...e.traces],
              };
              setSessions((prev) => new Map(prev).set(file.id, next));
            } else if (!analyze && plan) {
              notify(
                ordered
                  ? t("Notebook exited before the last cell finished.")
                  : t(
                      "Notebook exited early. The previous session is unchanged.",
                    ),
                "error",
              );
            }
            if (e.leaks?.length) {
              const lost = inUserLanguage(e.leaks);
              append(
                lost
                  .map(
                    ({ file, line, message }) => `${file}:${line}: ${message}`,
                  )
                  .join("\n"),
                "info",
              );
              if (builtRevision === revision.current)
                setProblems((found) => [...found, ...lost]);
              notify(
                t("Some memory was never freed. Problems shows where."),
                "hint",
              );
            }
            if (e.files.length)
              notify(
                plural(
                  e.files.length,
                  "{count} file available in the Files panel",
                  "{count} files available in the Files panel",
                ),
              );
            finish();
            break;
          case "failed":
            if (out) {
              out.error = true;
              out.text += "\n" + translateMessage(e.message);
            }
            update(outputs);
            if (e.problems?.length) {
              const found = inUserLanguage(e.problems);
              fail(
                found
                  .map(
                    ({ file, line, message }) => `${file}:${line}: ${message}`,
                  )
                  .join("\n"),
              );
              if (builtRevision === revision.current) {
                setProblems(explained(found, file));
                if (s.reveal !== "Manual") show("Problems");
              }
            } else fail(translateMessage(e.message));
            break;
        }
      };
      const bridge = navigator.serviceWorker?.controller
        ? new URL("./__clover_input__/", document.baseURI).href
        : "";
      worker.postMessage(
        {
          bytes,
          visualize,
          watches: watched?.variables.length,
          checked: build.checked,
          debug: build.debug ? debugStart() : undefined,
          profile: timing?.sites.length,
          coverage: measurement?.sites.length,
          fileName,
          args: runArgs,
          notebook: plan && {
            count: plan.steps.length,
            previous,
            // Run-through is a one-off prefix plan. In Free mode record its
            // input and clock observations so the next cell can replay it.
            ordered: analyze || !livesOn,
            livesOn: livesOn && languageOf(file) === "c++",
          },
          files: siblings.map((f) => ({ path: f.name, data: fileBytes(f) })),
          folders: allFolders(workspace),
          bridge,
        },
        [bytes.buffer],
      );
    };
    const c = getCompiler();
    c.onerror = (e) => {
      c.terminate();
      compiler.current = null;
      setReady(false);
      fail(e.message || t("Could not load Clang."));
    };
    c.onmessage = ({ data: e }: MessageEvent<Compiled>) => {
      if (c !== compiler.current || !running.current) return;
      if (e.type === "loading") {
        setPercent(e.percent);
        // The first C++ program downloads its library after Clang is there.
        setPhase("Loading");
        return;
      }
      if (e.type === "compiling") {
        setPhase("Compiling");
        setReady(true);
        return;
      }
      if (e.type === "failed") {
        setReady(false);
        fail(translateMessage(e.message));
        return;
      }
      if (!e.bytes && automatic) {
        // Nothing has run yet, so building again repeats no input or output.
        const more = explainLinks(
          e.problems,
          e.text,
          [file, ...linked],
          sources,
        ).needed;
        const outdated =
          remembered && e.problems.some((p) => p.file !== fileName);
        if (more.length || outdated) {
          // Remembered files may no longer fit, so look for them again.
          needed = more.length ? [...needed, ...more] : [];
          if (!more.length) remembered = false;
          linked = linkedFiles();
          build = inProject({ ...build, files: buildFiles() });
          c.postMessage(build);
          return;
        }
      }
      if (!e.bytes && watched && build.code !== original) {
        // A probe that cannot compile must never block the original build.
        // No program has executed yet, so retrying cannot duplicate I/O.
        watched = undefined;
        watches.message(
          file.id,
          t("Capture failed to compile. Running the original source."),
        );
        c.postMessage({ ...build, code: original });
        return;
      }
      const current = revision.current === builtRevision;
      const linkable =
        current && !notebook && !e.bytes
          ? explainLinks(e.problems, e.text, [file, ...linked], sources)
          : { problems: e.problems, report: undefined };
      if (current) {
        setLinkReport(linkable.report);
        setProblems(explained(linkable.problems, file));
      }
      if (e.bytes && automatic) {
        neededFiles.current.set(file.id, needed);
        if (linked.length) {
          const built = [file, ...linked];
          append(
            t("Linked automatically · {files}", {
              files: built.map((f) => f.name).join(", "),
            }),
            "info",
          );
          setLinkReport(automaticLinks(built, sources));
        }
      }
      if (e.text) append(e.text, e.bytes ? "info" : "error");
      if (!e.bytes) {
        const issue = linkable.problems.find((p) => p.severity === "error");
        if (notebook && issue) {
          const origin = cellIndex(issue.file) ?? -1;
          const i = ordered && notebook[origin] ? origin : (selected ?? origin);
          if (notebook[i])
            update(
              new Map([[i, { ...emptyOutput(), error: true, text: e.text }]]),
            );
        }
        if (s.reveal !== "Manual")
          show(current && e.problems.length ? "Problems" : "Terminal");
        notify(issue?.message || t("Build failed. See terminal."), "error");
        finish();
      } else if (action === "check" || action === "wasm") {
        if (action === "wasm")
          download(basename(file.name).replace(/\.[^.]+$/, ".wasm"), e.bytes);
        append(t("Build succeeded"), "ok");
        finish();
      } else launch(e.bytes);
    };
    c.postMessage(build);
  }
  const status =
    phase === "Loading"
      ? t("Loading Clang · {percent}%", { percent })
      : t(phases[phase]);
  const owner = last?.fileId ?? "";
  const repeat = last && resolveAction(last, workspace.files);
  const alternatives =
    last && !repeat ? alternativeTargets(last, workspace.files) : [];
  function rerun(choice?: string) {
    if (!last) return;
    const target =
      repeat ?? alternatives.find((option) => option.id === choice);
    if (target) run(target.file, target.index, last.action);
  }
  return {
    repeatLabel: repeat?.label,
    missingAction: last && !repeat ? actions[last.action] : undefined,
    alternatives,
    panel,
    watches,
    profile,
    coverage,
    debugging,
    debug,
    visualization,
    stepIndex,
    setStepIndex,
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
    charts,
    pictures,
    sounds,
    cellSounds,
    frame,
    artifacts,
    sources,
    selection,
    linkReport,
    chooseSources(next?: typeof selection) {
      selectSources(next);
      setLinkReport(undefined);
      setProblems([]);
      notify(
        next
          ? t("Build files selected. Use Run or Build only to try again.")
          : t("Using compiler settings for source files."),
      );
    },
    controls,
    draft,
    paste,
    input,
    run,
    rerun,
    restart,
    history: sessions.get(workspace.active)?.steps,
    isSavedOutput: (output: Output) => !(delivered in output),
    runThrough: (doc: Doc, index: number) =>
      run({ ...doc, executionMode: "top-to-bottom" }, index),
    stop,
    complete,
    check,
    understand,
    tryLibrary,
    clear: () => setLog([]),
    clearProblems: () => {
      revision.current++;
      // An edit does not change which files the last run linked.
      setLinkReport((report) => (report?.automatic ? report : undefined));
      setProfile(undefined);
      setCoverage(undefined);
      setProblems([]);
    },
    ready,
    append,
  };
}
export type Runner = ReturnType<typeof useRunner>;
