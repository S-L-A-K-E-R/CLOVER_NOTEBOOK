import { watchCollector } from "./watch.ts";
import { profiler } from "./profiler.ts";
import { coverageCounters } from "./coverage.ts";
import { recorder } from "./recording.ts";
import { fileTree, writtenFiles } from "./fileTree.ts";
import { keepFileFacts } from "./fileFacts.ts";
import { fixWasi } from "./wasiFixes.ts";
import {
  ConsoleStdout,
  PreopenDirectory,
  WASI,
  WASIProcExit,
} from "@bjorn3/browser_wasi_shim";
import { chartLimits } from "../charts.ts";
import { chartRecorder } from "./chartRecorder.ts";
import { mediaRecorder } from "./mediaRecorder.ts";
import { endings } from "./ending.ts";
import { stackTraces } from "./stackTrace.ts";
import { threads, withOwnLocals, type StackSwitching } from "./threads.ts";
import { SessionRun } from "./session.ts";
import type {
  Answer,
  Controls,
  Draw,
  Event,
  Execute,
  Frame,
} from "./protocol.ts";
import { debugSession } from "./debugger/session.ts";
import type { DebugCommand, Stopped } from "./debugger/protocol.ts";
import { checks } from "./mistakes.ts";
import { explainCrash } from "./crash.ts";
import { cellIndex } from "../notebook.ts";
import { t } from "../i18n/translate.ts";

export type Question =
  Frame | { type: "input" } | { type: "stopped"; stopped: Stopped };
type Host = {
  send: (m: Event) => void;
  exchange: (m: Question) => Promise<Answer> | Answer;
  // Hands over what the user asks of the debugger while the program runs.
  listen?: (hear: (command: DebugCommand) => void) => void;
  async: boolean;
  // Width of DrawText output. Only a browser can measure its own fonts.
  measureText?: (text: string, size: number) => number;
};
// Outside of the workspace, so its files disappear with the program. A folder of
// the workspace with the same name could not be reached.
const temporaryFolder = "/.clover-tmp";
const encode = new TextEncoder();
const decode = new TextDecoder();
const wasm = WebAssembly as typeof WebAssembly & StackSwitching;
export const supportsJSPI =
  typeof wasm.Suspending === "function" && typeof wasm.promising === "function";

export async function execute(job: Execute, host: Host) {
  const { send, exchange } = host;
  const watches = job.watches ? watchCollector(job.watches) : undefined;
  const profile = job.profile ? profiler(job.profile) : undefined;
  const session = job.notebook && new SessionRun(job.notebook);
  const root = new PreopenDirectory(
    ".",
    fileTree(job.files, job.folders).contents,
  );
  let text = "",
    channel = false,
    total = 0,
    last = 0;
  const charts = chartRecorder();
  function flush() {
    if (text) send({ type: "output", text, stderr: channel });
    text = "";
    last = performance.now();
  }
  function finishCell() {
    flush();
    const drawn = charts.take();
    if (drawn.series.length) send({ type: "series", series: drawn.series });
    if (drawn.charts.length) send({ type: "charts", charts: drawn.charts });
    media.nextCell();
  }
  const stream = (stderr: boolean) => {
    const decoder = new TextDecoder();
    return new ConsoleStdout((chunk) => {
      if (session?.hidden) return;
      total += chunk.length;
      if (total > 512 * 1024)
        throw Error(
          t(
            "Output stopped at 512 KiB. Check the program for an endless loop.",
          ),
        );
      if (channel !== stderr) flush();
      channel = stderr;
      text += decoder.decode(chunk, { stream: true });
      if (text.length >= 8192 || performance.now() - last > 32) flush();
    });
  };
  const ownFiles = new Set([
    job.fileName,
    ...job.files.map((file) => file.path),
  ]);
  const isCell = (file: string) => cellIndex(file) !== undefined;
  const debug =
    job.debug &&
    debugSession(
      job.bytes,
      (file) => ownFiles.has(file),
      job.debug,
      () => wasi.inst.exports,
      (stopped) => {
        flush();
        return exchange({ type: "stopped", stopped });
      },
    );
  const args = [job.fileName, ...job.args];
  // The place for current_zone() in C++, see scripts/timezones.cpp.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const environment = ["TMPDIR=" + temporaryFolder];
  if (zone) environment.push("TZ=" + zone);
  const wasi = new WASI(args, environment, [
    new ConsoleStdout(() => {}),
    stream(false),
    stream(true),
    root,
    new PreopenDirectory(temporaryFolder, new Map()),
  ]);
  fixWasi(wasi);
  const mem = () => wasi.inst.exports.memory.buffer;
  const view = () => new DataView(mem());
  const media = mediaRecorder(mem);
  // A notebook replays what cells saw, so that they give the same results.
  let settle = (_at: number, _size: number, write: () => number): unknown =>
    write();
  if (session) {
    // Both WASI imports write their result into guest memory. Preserve those
    // bytes so a time-based seed or random draw keeps its original value.
    const sample = (
      type: "clock" | "random",
      ptr: number,
      size: number,
      call: () => unknown,
    ) => {
      const saved = session.read(type);
      const data = new Uint8Array(mem(), ptr, size);
      if (saved) {
        if (saved.bytes.length !== size)
          throw Error(
            t("Random input size changed. Restart the notebook session."),
          );
        data.set(saved.bytes);
        return 0;
      }
      const status = call();
      session.record({ type, bytes: data.slice() });
      return status;
    };
    const { clock_time_get, random_get } = wasi.wasiImport;
    wasi.wasiImport.clock_time_get = (id, precision, ptr) =>
      sample("clock", ptr, 8, () => clock_time_get(id, precision, ptr));
    wasi.wasiImport.random_get = (ptr, size) =>
      sample("random", ptr, size, () => random_get(ptr, size));
    settle = (at, size, write) => sample("clock", at, size, write);
  }
  keepFileFacts(wasi, settle);
  const str = (ptr: number, n = 512) => {
    const b = new Uint8Array(mem(), ptr, Math.min(n, mem().byteLength - ptr));
    const end = b.indexOf(0);
    return decode.decode(end < 0 ? b : b.subarray(0, end));
  };
  // The shim sizes argv using JS string lengths. UTF-8 needs byte counts.
  wasi.wasiImport.args_sizes_get = (argc: number, size: number) => {
    view().setUint32(argc, args.length, true);
    view().setUint32(
      size,
      args.reduce((n, a) => n + encode.encode(a).length + 1, 0),
      true,
    );
    return 0;
  };
  let input: Uint8Array = new Uint8Array(),
    eof = false;
  const originalRead = wasi.wasiImport.fd_read;
  const read = (fd: number, ptr: number, len: number, nread: number) => {
    if (fd !== 0) return originalRead(fd, ptr, len, nread);
    const deliver = (answer?: Answer) => {
      if (answer) {
        if (answer.input == null) eof = true;
        else input = encode.encode(answer.input + "\n");
      }
      const m = view();
      let count = 0;
      for (let i = 0; i < len && input.length; i++, ptr += 8) {
        const out = m.getUint32(ptr, true),
          size = m.getUint32(ptr + 4, true);
        const part = input.subarray(0, size);
        new Uint8Array(mem(), out, part.length).set(part);
        input = input.subarray(part.length);
        count += part.length;
      }
      m.setUint32(nread, count, true);
      return 0;
    };
    if (eof || input.length || !len) return deliver();
    flush();
    const saved = session?.read("input");
    if (saved) return deliver(saved);
    const accept = (answer: Answer) => {
      profile?.resume();
      session?.record({ type: "input", input: answer.input ?? null });
      return deliver(answer);
    };
    profile?.pause();
    const answer = exchange({ type: "input" });
    return answer instanceof Promise ? answer.then(accept) : accept(answer);
  };
  const recording = job.visualize ? recorder() : undefined;
  const turns = threads(
    () => wasi.inst.exports,
    host.async ? wasm : undefined,
    profile?.turn ?? recording?.turn ?? debug?.turn,
    debug?.ended,
  );
  // While the program is stopped, its other threads wait too.
  const holdAll = (fn: (...args: number[]) => unknown) =>
    host.async ? new wasm.Suspending(fn) : fn;
  const suspend = (fn: (...args: number[]) => unknown) =>
    host.async
      ? new wasm.Suspending(async (...args: number[]) => {
          const result = fn(...args);
          // A notebook repeats earlier cells, and when an answer came would
          // decide which thread goes on.
          return result instanceof Promise && !session
            ? turns.meanwhile(result)
            : result;
        })
      : fn;
  let width = 640,
    height = 360,
    title = "",
    fps = 60,
    closed = false,
    draw: Draw[] = [];
  let controls: Controls = { x: 0, y: 0, keys: [], buttons: 0 };
  // Characters typed since the previous frame, for GetCharPressed
  let typed: string[] = [];
  const control = (next: Controls) => {
    controls = next;
    typed = [...(next.typed ?? "")];
  };
  const started = performance.now();
  let prev = started,
    dt = 1 / 60;
  const frame = () => {
    flush();
    const saved = session?.read("frame");
    if (saved) {
      control(saved.controls);
      dt = saved.dt;
      prev = performance.now();
      return;
    }
    profile?.pause();
    const capture = (answer: Answer) => {
      profile?.resume();
      control(answer.controls ?? { ...controls, typed: "", wheel: 0 });
      const now = performance.now();
      dt = (now - prev) / 1000;
      prev = now;
      session?.record({ type: "frame", controls, dt });
    };
    const present = () => {
      const reply = exchange({ type: "frame", width, height, title, draw });
      draw = [];
      return reply instanceof Promise ? reply.then(capture) : capture(reply);
    };
    const delay = 1000 / fps - (performance.now() - prev);
    if (host.async && delay > 0)
      return new Promise<void>((r) => setTimeout(r, delay)).then(present);
    return present();
  };
  const coverage = job.coverage ? coverageCounters(job.coverage) : undefined;
  const checked = job.checked
    ? checks(job.bytes, mem, (file) => ownFiles.has(file) || isCell(file))
    : undefined;
  let nextBreath = 0;
  const ending = endings();
  const traces = stackTraces();
  const imports = {
    wasi_snapshot_preview1: ending.guard({
      ...wasi.wasiImport,
      fd_read: suspend(read),
    }),
    clover: ending.guard({
      ...turns.imports,
      stack_frames: (at: number, most: number) => {
        const frames = traces.frames().slice(0, most);
        new Uint32Array(mem(), at, frames.length).set(frames);
        return frames.length;
      },
      stack_name: (frame: number, at: number, size: number) => {
        const name = encode.encode(traces.name(frame));
        const part = name.subarray(0, size);
        new Uint8Array(mem(), at, part.length).set(part);
        return name.length;
      },
      ...checked?.imports,
      ...(debug && {
        debug_check: debug.check,
        debug_wait: holdAll(debug.stop),
        // Messages of the page only arrive while nothing runs.
        debug_breathe: holdAll(() => {
          if (!host.async || performance.now() < nextBreath) return undefined;
          nextBreath = performance.now() + 50;
          return new Promise((resolve) => setTimeout(resolve));
        }),
      }),
      ...recording?.imports,
      ...profile?.imports,
      ...watches?.imports,
      ...(coverage && { cover: coverage.cover }),
      cell: (index: number) => {
        if (!session) throw Error(t("Missing notebook session."));
        finishCell();
        session.enter(index);
        if (!session.silent && !session.complete) send({ type: "cell", index });
      },
      plot: (name: number, x: number, y: number) => {
        if (!session?.hidden) charts.point(str(name, 128) || "Series", x, y);
      },
      plot_chart: (title: number, x: number, y: number) => {
        if (session?.hidden) return;
        const text = (ptr: number) => (ptr ? str(ptr) || undefined : undefined);
        charts.start({ title: text(title), x: text(x), y: text(y) });
      },
      plot_bar: (name: number, label: number, value: number) => {
        if (session?.hidden) return;
        charts.bar(str(name, 128) || "Series", str(label, 128), value);
      },
      plot_histogram: (name: number, value: number) => {
        if (!session?.hidden) charts.sample(str(name, 128) || "Series", value);
      },
      plot_bins: (count: number) => {
        if (!session?.hidden) charts.bins(count);
      },
      plot_heatmap: (
        name: number,
        values: number,
        rows: number,
        columns: number,
      ) => {
        if (session?.hidden) return;
        const count = rows * columns;
        if (rows < 1 || columns < 1 || count > chartLimits.cells)
          throw Error(
            t(
              "plot_heatmap needs at least one row and column, and up to 65,536 values.",
            ),
          );
        if (!values || values % 8 || values + count * 8 > mem().byteLength)
          throw Error(t("plot_heatmap needs a pointer to its double values."));
        charts.heatmap(
          str(name, 128) || "Heatmap",
          [...new Float64Array(mem(), values, count)],
          columns,
        );
      },
      picture: (
        title: number,
        pixels: number,
        width: number,
        height: number,
        channels: number,
      ) => {
        if (session?.hidden) return;
        flush();
        const picture = media.picture(
          title ? str(title) : "",
          pixels,
          width,
          height,
          channels,
        );
        send({ type: "picture", picture });
      },
      sound: (
        title: number,
        samples: number,
        frames: number,
        channels: number,
        rate: number,
      ) => {
        if (session?.hidden) return;
        flush();
        const sound = media.sound(
          title ? str(title) : "",
          samples,
          frames,
          channels,
          rate,
        );
        send({ type: "sound", sound });
      },
      InitWindow: (w: number, h: number, p: number) => {
        if (w <= 0 || h <= 0 || w > 2560 || h > 1600)
          throw Error(t("Choose a canvas up to 2560 × 1600."));
        width = w;
        height = h;
        title = str(p);
        closed = false;
      },
      CloseWindow: () => {
        closed = true;
      },
      WindowShouldClose: () => Number(closed || controls.keys.includes(256)),
      GetTime: () => {
        const saved = session?.read("time");
        if (saved) return saved.seconds;
        const seconds = (performance.now() - started) / 1000;
        session?.record({ type: "time", seconds });
        return seconds;
      },
      GetFrameTime: () => dt,
      SetTargetFPS: (n: number) => {
        fps = Math.max(1, Math.min(n || 60, 120));
      },
      GetScreenWidth: () => width,
      GetScreenHeight: () => height,
      GetMouseX: () => controls.x,
      GetMouseY: () => controls.y,
      GetMouseWheelMove: () => controls.wheel ?? 0,
      GetCharPressed: () => typed.shift()?.codePointAt(0) ?? 0,
      MeasureText: (text: number, size: number) => {
        const line = str(text, 1024);
        return Math.ceil(
          host.measureText?.(line, size) ?? line.length * size * 0.6,
        );
      },
      IsKeyDown: (key: number) => Number(controls.keys.includes(key)),
      IsMouseButtonDown: (b: number) => Number(!!(controls.buttons & (1 << b))),
      canvas: (
        op: number,
        x: number,
        y: number,
        a: number,
        b: number,
        color: number,
        label: number,
      ) => {
        if (session?.hidden) return;
        if (draw.length >= 30000)
          throw Error(t("Frame exceeds 30,000 primitives."));
        draw.push([op, x, y, a, b, color, label ? str(label, 1024) : ""]);
      },
      EndDrawing: suspend(frame),
    }),
  };
  const mod = await WebAssembly.compile(
    withOwnLocals(debug?.bytes ?? job.bytes),
  );
  const instance = await WebAssembly.instantiate(mod, imports);
  wasi.inst = instance as unknown as WASI["inst"];
  debug?.start();
  if (debug) host.listen?.(debug.receive);
  let code = 0;
  try {
    await turns.run(instance.exports._start as () => void);
  } catch (e) {
    const reason = ending.reason(e);
    if (reason instanceof WASIProcExit) code = reason.code;
    else if (debug) {
      await debug.crashed(explainCrash(reason, false));
      throw reason;
    } else if (checked && reason instanceof Error)
      throw checked.explain(reason, explainCrash(reason, !!job.notebook));
    else throw reason;
  } finally {
    finishCell();
    if (recording) send({ type: "recording", data: recording.data });
  }
  if (profile) send({ type: "profile", ...profile.finish() });
  if (coverage) send({ type: "coverage", hits: coverage.hits });
  const files = writtenFiles(root.dir, job.files);
  const leaks = session ? undefined : checked?.leaks(instance.exports);
  send({
    type: "exit",
    code,
    files,
    traces: session?.result,
    captures: watches?.values,
    leaks,
  });
}
