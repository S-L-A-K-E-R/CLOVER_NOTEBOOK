import type { Doc } from "../model.ts";
import type { instrument, Site } from "./instrument.ts";

export type Sample = { site: number; values: Map<number, string[]> };
export type Recording = { samples: Sample[]; truncated: boolean };

// Keep instrumentation off the console and batch the bounded recording into
// one message. Hitting a limit never aborts the student's program.
export function recorder() {
  const data: Recording = { samples: [], truncated: false };
  let count = 0;
  function step(site: number) {
    if (data.samples.length >= 1500) data.truncated = true;
    if (!data.truncated) data.samples.push({ site, values: new Map() });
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
};
export type Playback = {
  file: Doc;
  steps: Snapshot[];
  variables: ReturnType<typeof instrument>["variables"];
  truncated: boolean;
};

// Retain the suspended caller by reference. Recursion gives each invocation
// a distinct history without copying the entire stack at every step.
export function playback(
  file: Doc,
  { sites, variables }: ReturnType<typeof instrument>,
  data: Recording,
): Playback {
  const steps: Snapshot[] = [];
  let active: Snapshot | undefined;
  for (const sample of data.samples) {
    const site = sites[sample.site];
    if (!site) continue;
    const enter = site.kind === "Call",
      leave = site.kind === "Return";
    const current: Snapshot = {
      ...site,
      result: leave ? sample.values.get(-1)?.[0] : undefined,
      caller: enter ? active : active?.caller,
      values: leave && active ? active.values : sample.values,
      previous: enter ? undefined : active?.values,
    };
    steps.push(current);
    active = leave ? current.caller : current;
  }
  return { file, steps, variables, truncated: data.truncated };
}
