import type { Execute, Observation, Trace } from "./protocol.ts";
import { msg, t } from "../i18n/translate.ts";

const mismatch = msg(
  "Earlier input or timing changed. Restart the notebook session or use Run All.",
);

// One trace per successful execution, including steps with no host calls.
// Rebuild previous state silently, then collect only the new step(s). In
// particular, replay must never read a new line on behalf of an old scanf.
export class SessionRun {
  private step = -1;
  private cursor = 0;
  private samples = 0;
  private bytes = 0;
  private fresh: Trace[] = [];
  private readonly previous: Trace[];
  private readonly count: number;
  private readonly recording: boolean;
  private readonly quietEnd: boolean;

  constructor(job: NonNullable<Execute["notebook"]>) {
    this.recording = !job.ordered;
    this.previous = this.recording ? job.previous : [];
    this.count = job.count;
    this.quietEnd = !!job.livesOn;
    for (const trace of this.previous)
      for (const event of trace) this.measure(event);
  }

  get silent() {
    return this.previous.length > 0 && this.step < this.previous.length;
  }

  get complete() {
    return this.step === this.count;
  }

  // Past steps, and what C++ prints while it destroys the objects that the next
  // cell uses again.
  get hidden() {
    return this.silent || (this.quietEnd && this.complete);
  }

  get result() {
    return this.complete ? this.fresh : undefined;
  }

  enter(index: number) {
    if (index !== this.step + 1 || index > this.count)
      throw Error(t("Invalid notebook cell transition."));
    if (
      this.step >= 0 &&
      this.silent &&
      this.cursor !== this.previous[this.step].length
    )
      throw Error(t(mismatch));
    this.step = index;
    this.cursor = 0;
    if (!this.silent && !this.complete) this.fresh.push([]);
  }

  read<T extends Observation["type"]>(type: T) {
    if (this.step < 0 || !this.silent) return;
    const event = this.previous[this.step][this.cursor++];
    if (event?.type !== type) throw Error(t(mismatch));
    return event as Extract<Observation, { type: T }>;
  }

  record(event: Observation) {
    if (!this.recording || this.step < 0 || this.complete) return;
    this.measure(event);
    this.fresh.at(-1)!.push(event);
  }

  private measure(event: Observation) {
    if ("bytes" in event) this.bytes += event.bytes.byteLength;
    if (event.type === "input") this.bytes += (event.input?.length ?? 0) * 2;
    if (++this.samples > 100000 || this.bytes > 8 * 1024 * 1024)
      throw Error(
        t("Notebook input history full. Restart the session or use Run All."),
      );
  }
}
