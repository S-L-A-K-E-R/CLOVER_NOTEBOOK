import type { Doc } from "../model.ts";
import type { instrument, Site } from "./instrument.ts";

export type Sample = {
  site: number;
  /** Which thread took this step. The main one is 0. */
  thread: number;
  values: Map<number, string[]>;
};
export type Recording = { samples: Sample[]; truncated: boolean };

// Keep instrumentation off the console and batch the bounded recording into
// one message. Hitting a limit never aborts the student's program.
export function recorder() {
  const data: Recording = { samples: [], truncated: false };
  let count = 0;
  let thread = 0;
  function step(site: number) {
    if (data.samples.length >= 1500) data.truncated = true;
    if (!data.truncated) data.samples.push({ site, thread, values: new Map() });
  }
  function value(id: number, x: number | bigint) {
    const sample = data.samples.at(-1);
    if (!sample || data.truncated) return;
    if (++count > 64000) {
      data.samples.pop();
      data.truncated = true;
      return;
    }
    const items = sample.values.get(id) ?? [];
    items.push(String(x));
    sample.values.set(id, items);
  }
  return {
    data,
    /** Another thread goes on. */
    turn: (id: number) => void (thread = id),
    imports: {
      step,
      integer: value,
      real: value,
      positive: (id: number, x: bigint) => value(id, BigInt.asUintN(64, x)),
    },
  };
}

export type Snapshot = Site & {
  caller?: Snapshot;
  result?: string;
  values: Sample["values"];
  previous?: Sample["values"];
  /** Counts from 1, in the order in which the threads took their first step. */
  thread: number;
};
export type Playback = {
  file: Doc;
  steps: Snapshot[];
  variables: ReturnType<typeof instrument>["variables"];
  truncated: boolean;
  threads: number;
};

// Retain the suspended caller by reference. Recursion gives each invocation
// a distinct history without copying the entire stack at every step.
export function playback(
  file: Doc,
  { sites, variables }: ReturnType<typeof instrument>,
  data: Recording,
): Playback {
  const steps: Snapshot[] = [];
  // Each thread has calls of its own.
  const threads: number[] = [];
  const last = new Map<number, Snapshot | undefined>();
  for (const sample of data.samples) {
    const site = sites[sample.site];
    if (!site) continue;
    if (!threads.includes(sample.thread)) threads.push(sample.thread);
    const active = last.get(sample.thread);
    const enter = site.kind === "Call",
      leave = site.kind === "Return";
    const current: Snapshot = {
      ...site,
      result: leave ? sample.values.get(-1)?.[0] : undefined,
      caller: enter ? active : active?.caller,
      values: leave && active ? active.values : sample.values,
      previous: enter ? undefined : active?.values,
      thread: threads.indexOf(sample.thread) + 1,
    };
    steps.push(current);
    last.set(sample.thread, leave ? current.caller : current);
  }
  return {
    file,
    steps,
    variables,
    truncated: data.truncated,
    threads: threads.length,
  };
}
