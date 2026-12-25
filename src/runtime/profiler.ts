import type { Doc } from "../model.ts";
import { probeSource } from "./probes.ts";
import { t } from "../i18n/translate.ts";

const prelude = (extern: string) => `
${extern}__attribute__((import_module("clover"),import_name("profile_enter"))) void __cp_enter(int);
${extern}__attribute__((import_module("clover"),import_name("profile_leave"))) void __cp_leave(int);
static void __cp_close(int *id){ __cp_leave(*id); }
`;

export function profileSource(source: string, file: string, notebook: boolean) {
  const {
    cpp,
    functions: all,
    insert,
    locate,
    build,
  } = probeSource(source, file, notebook);
  // A coroutine is left and entered again, which would mix up the calls.
  const functions = all.filter((f) => !f.suspends);
  const sites = functions.map(({ body, id, fn }, i) => {
    // Cleanup runs after the return expression, including recursive calls.
    insert(
      body.from + 1,
      `int __cp_frame __attribute__((cleanup(__cp_close)))=${i};__cp_enter(${i});`,
    );
    return {
      fn,
      ...(notebook && fn === "main" ? { cell: -1, line: 0 } : locate(id.from)),
    };
  });
  return { code: build(prelude(cpp ? 'extern "C" ' : "")), sites };
}

export type Timing = { calls: number; self: number; total: number };
export type Profile = {
  file: Doc;
  rows: (Timing & { fn: string; cell: number; line: number })[];
  incomplete: boolean;
};

export function profiler(count: number, clock = () => performance.now()) {
  const timings: Timing[] = Array.from({ length: count }, () => ({
    calls: 0,
    self: 0,
    total: 0,
  }));
  // Each thread has calls of its own, which take no time while others run.
  const newThread = () => ({
    stack: [] as { id: number; start: number; children: number }[],
    away: 0,
    left: 0,
  });
  let thread = newThread();
  let current = 0;
  const threads = new Map([[current, thread]]);
  let excluded = 0,
    paused: number | undefined,
    incomplete = false;
  const running = () => (paused ?? clock()) - excluded;
  const time = () => running() - thread.away;
  function close(end: number) {
    const { stack } = thread;
    const frame = stack.pop()!;
    const span = Math.max(0, end - frame.start);
    const row = timings[frame.id];
    row.self += Math.max(0, span - frame.children);
    row.total += span;
    const parent = stack.at(-1);
    if (parent) parent.children += span;
  }
  function turn(id: number) {
    if (id === current) return;
    thread.left = running();
    current = id;
    thread = threads.get(id) ?? newThread();
    threads.set(id, thread);
    thread.away += running() - thread.left;
  }
  return {
    imports: {
      profile_enter(id: number) {
        const { stack } = thread;
        if (!timings[id] || stack.length >= 32768)
          throw Error(t("Invalid profiler frame or depth limit reached."));
        timings[id].calls++;
        stack.push({ id, start: time(), children: 0 });
      },
      profile_leave(id: number) {
        if (thread.stack.at(-1)?.id !== id) {
          incomplete = true;
          return;
        }
        close(time());
      },
    },
    /** Another thread goes on. The main one is 0. */
    turn,
    pause() {
      paused ??= clock();
    },
    resume() {
      if (paused !== undefined) excluded += clock() - paused;
      paused = undefined;
    },
    finish() {
      // exit() can terminate the program without unwinding C scopes.
      for (const id of threads.keys()) {
        turn(id);
        if (thread.stack.length) incomplete = true;
        const end = time();
        while (thread.stack.length) close(end);
      }
      return { timings, incomplete };
    },
  };
}
