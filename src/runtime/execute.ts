import { watchCollector } from "./watch.ts";
import { profiler } from "./profiler.ts";
import { coverageCounters } from "./coverage.ts";
import { recorder } from "./recording.ts";
import {
  ConsoleStdout,
  File,
  PreopenDirectory,
  WASI,
  WASIProcExit,
} from "@bjorn3/browser_wasi_shim";
import type { Series } from "../model.ts";
import { SessionRun } from "./session.ts";
import type {
  Answer,
  Controls,
  Draw,
  Event,
  Execute,
  Frame,
} from "./protocol.ts";

type Host = {
  send: (m: Event) => void;
  exchange: (m: Frame | { type: "input" }) => Promise<Answer> | Answer;
  async: boolean;
};
const encode = new TextEncoder();
const decode = new TextDecoder();
type Jspi = typeof WebAssembly & {
  Suspending: new (fn: Function) => WebAssembly.ImportValue;
  promising: (fn: Function) => () => Promise<void>;
};
const wasm = WebAssembly as Jspi;
export const supportsJSPI =
  typeof wasm.Suspending === "function" && typeof wasm.promising === "function";

export async function execute(job: Execute, host: Host) {
  const { send, exchange } = host;
  const watches = job.watches ? watchCollector(job.watches) : undefined;
  const profile = job.profile ? profiler(job.profile) : undefined;
  const session = job.notebook && new SessionRun(job.notebook);
  const root = new PreopenDirectory(
    ".",
    new Map(job.files.map((f) => [f.path, new File(encode.encode(f.content))])),
  );
  let text = "",
    channel = false,
    total = 0,
    last = 0;
  let points = 0,
    series: Series[] = [];
  function flush() {
    if (text) send({ type: "output", text, stderr: channel });
    text = "";
    last = performance.now();
  }
  function finishCell() {
    flush();
    if (series.length) send({ type: "series", series });
    series = [];
  }
  const stream = (stderr: boolean) => {
    const decoder = new TextDecoder();
    return new ConsoleStdout((chunk) => {
      if (session?.silent) return;
      total += chunk.length;
      if (total > 512 * 1024)
        throw Error(
          "Output stopped at 512 KiB. Check the program for an endless loop.",
        );
      if (channel !== stderr) flush();
      channel = stderr;
      text += decoder.decode(chunk, { stream: true });
      if (text.length >= 8192 || performance.now() - last > 32) flush();
    });
  };
  const args = [job.fileName, ...job.args];
  const wasi = new WASI(
    args,
    [],
    [new ConsoleStdout(() => {}), stream(false), stream(true), root],
  );
  const mem = () => wasi.inst.exports.memory.buffer;
  const view = () => new DataView(mem());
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
            "Random input size changed. Restart the notebook session.",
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
  }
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
  const suspend = (fn: (...args: number[]) => unknown) =>
    host.async
      ? new wasm.Suspending(async (...args: number[]) => fn(...args))
      : fn;
  let width = 640,
    height = 360,
    title = "",
    fps = 60,
    closed = false,
    draw: Draw[] = [];
  let controls: Controls = { x: 0, y: 0, keys: [], buttons: 0 };
  const started = performance.now();
  let prev = started,
    dt = 1 / 60;
  const frame = () => {
    flush();
    const saved = session?.read("frame");
    if (saved) {
      controls = saved.controls;
      dt = saved.dt;
      prev = performance.now();
      return;
    }
    profile?.pause();
    const capture = (answer: Answer) => {
      profile?.resume();
      controls = answer.controls ?? controls;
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
  const recording = job.visualize ? recorder() : undefined;
  const imports = {
    wasi_snapshot_preview1: { ...wasi.wasiImport, fd_read: suspend(read) },
    clover: {
      ...recording?.imports,
      ...profile?.imports,
      ...watches?.imports,
      ...(coverage && { cover: coverage.cover }),
      cell: (index: number) => {
        if (!session) throw Error("Missing notebook session.");
        finishCell();
        session.enter(index);
        if (!session.silent && !session.complete) send({ type: "cell", index });
      },
      plot: (ptr: number, x: number, y: number) => {
        if (session?.silent) return;
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        if (++points > 20000)
          throw Error("Plot limit reached (20,000 points per run).");
        const name = str(ptr, 128) || "Series";
        let s = series.find((s) => s.name === name);
        if (!s) {
          if (series.length >= 16)
            throw Error("A plot can contain up to 16 series.");
          s = { name, points: [] };
          series.push(s);
        }
        s.points.push([x, y]);
      },
      InitWindow: (w: number, h: number, p: number) => {
        if (w <= 0 || h <= 0 || w > 2560 || h > 1600)
          throw Error("Choose a canvas up to 2560 × 1600.");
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
        if (session?.silent) return;
        if (draw.length >= 30000)
          throw Error("Frame exceeds 30,000 primitives.");
        draw.push([op, x, y, a, b, color, label ? str(label, 1024) : ""]);
      },
      EndDrawing: suspend(frame),
    },
  };
  const mod = await WebAssembly.compile(job.bytes);
  const instance = await WebAssembly.instantiate(mod, imports);
  wasi.inst = instance as unknown as WASI["inst"];
  let code = 0;
  try {
    const start = instance.exports._start as () => void;
    if (host.async) await wasm.promising(start)();
    else start();
  } catch (e) {
    if (e instanceof WASIProcExit) code = e.code;
    else throw e;
  } finally {
    finishCell();
    if (recording) send({ type: "recording", data: recording.data });
  }
  if (profile) send({ type: "profile", ...profile.finish() });
  if (coverage) send({ type: "coverage", hits: coverage.hits });
  const files = [];
  for (const [name, node] of root.dir.contents) {
    if (
      node instanceof File &&
      node.size <= 4n * 1024n * 1024n &&
      files.length < 50
    ) {
      const old = job.files.find((f) => f.path === name);
      if (!old || decode.decode(node.data) !== old.content)
        files.push({ name, data: node.data });
    }
  }
  send({
    type: "exit",
    code,
    files,
    traces: session?.result,
    captures: watches?.values,
  });
}
