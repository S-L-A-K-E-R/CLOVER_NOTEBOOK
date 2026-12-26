import { uid, type Cell, type Doc } from "./model.ts";
import { basename, dirname } from "./paths.ts";
import { msg, plural, t } from "./i18n/translate.ts";

// History: one line for each thing that happened to a file, newest first. A line
// holds the file as it was right after, so going back to it is always possible.
// A deletion holds the file as it was right before.

export type StepKind =
  | "created"
  | "copied"
  | "imported"
  | "received"
  | "edited"
  | "formatted"
  | "symbol"
  // The paths of other files in it, after those were renamed or moved.
  | "paths"
  | "renamed"
  | "moved"
  | "deleted"
  | "replaced"
  | "restored"
  | "snapshot"
  // The file as it was before its first recorded change.
  | "start";

export type HistoryStep = {
  id: string;
  when: number;
  file: Doc;
  // Missing in lines saved before Clover recorded what happened.
  kind?: StepKind;
  // What the kind alone can't say: the old path, or the names of a symbol.
  detail?: string;
  // For "restored": the time of the line that was chosen.
  back?: number;
  added?: number;
  removed?: number;
  // One line for many files. `file` then only names the first of them.
  count?: number;
  // Promised to the user, so ordinary edits never push it out.
  keep?: true;
};

// Why files are about to change, when comparing them can't tell.
export type Cause = Pick<HistoryStep, "detail" | "back" | "keep"> & {
  kind: StepKind;
};

// Snapshots, deletions and the state before a change of many files at once.
export const historyLimit = 20;
// Everything else. Every autosave writes these lines, so they stay small.
const stepLimit = 60;
const sizeLimit = 4 * 1024 * 1024;
// Typing in one file stays one line for this long.
const editWindow = 2 * 60_000;
// More files than this at once share a line.
const groupAbove = 3;

const sameBytes = (a?: Uint8Array, b?: Uint8Array) =>
  a === b ||
  (!!a && !!b && a.length === b.length && a.every((byte, i) => byte === b[i]));
const sameCells = (a?: Cell[], b?: Cell[]) =>
  a === b ||
  (!!a &&
    !!b &&
    a.length === b.length &&
    a.every((c, i) => c.kind === b[i].kind && c.source === b[i].source));

// Whether two states hold the same work. Outputs are only results of it.
export const sameContents = (a: Doc, b: Doc) =>
  a === b ||
  (a.source === b.source &&
    sameCells(a.cells, b.cells) &&
    sameBytes(a.bytes, b.bytes));

const lines = (doc: Doc) =>
  doc.cells
    ? doc.cells.flatMap((c) => c.source.split("\n"))
    : doc.source.split("\n");

// How many lines are new and how many are gone, wherever they are.
export function lineCounts(before: Doc, after: Doc) {
  if (before.bytes || after.bytes) return {};
  const old = new Map<string, number>();
  for (const line of lines(before)) old.set(line, (old.get(line) ?? 0) + 1);
  let added = 0;
  for (const line of lines(after)) {
    const left = old.get(line);
    if (left) old.set(line, left - 1);
    else added++;
  }
  let removed = 0;
  for (const left of old.values()) removed += left;
  return { added, removed };
}

const sizes = new WeakMap<Doc, number>();
function size(doc: Doc) {
  let known = sizes.get(doc);
  if (known === undefined) {
    known =
      doc.source.length +
      (doc.bytes?.length ?? 0) +
      (doc.cells ? JSON.stringify(doc.cells).length : 0);
    sizes.set(doc, known);
  }
  return known;
}

function trim(steps: HistoryStep[]) {
  let kept = 0;
  let others = 0;
  let total = 0;
  return steps.filter((step) => {
    if (step.keep || !step.kind) return ++kept <= historyLimit;
    total += size(step.file);
    // Going back adds two lines. Keep both, however large the file is.
    return ++others <= 2 || (others <= stepLimit && total <= sizeLimit);
  });
}

const lastOf = (steps: HistoryStep[], id: string) =>
  steps.findIndex((s) => !s.count && s.file.id === id);

// Makes sure that the newest line of a file holds its present state, including
// the outputs of runs since then.
function remember(
  steps: HistoryStep[],
  doc: Doc,
  when: number,
  keep?: true,
): HistoryStep[] {
  const i = lastOf(steps, doc.id);
  const last = steps[i];
  if (!last || !sameContents(last.file, doc))
    return [{ id: uid(), when, kind: "start", file: doc, keep }, ...steps];
  const { name } = last.file;
  return steps.with(i, {
    ...last,
    file: name === doc.name ? doc : { ...doc, name },
    keep: last.keep ?? keep,
  });
}

function edit(steps: HistoryStep[], before: Doc, after: Doc, when: number) {
  const top = steps[0];
  if (
    top?.kind === "edited" &&
    top.file.id === after.id &&
    when - top.when < editWindow
  ) {
    const earlier = steps.slice(1);
    const base = earlier[lastOf(earlier, after.id)]?.file;
    // Undone or typed back: nothing happened.
    if (base && sameContents(base, after))
      return remember(earlier, after, when);
    if (base)
      return [{ ...top, file: after, ...lineCounts(base, after) }, ...earlier];
  }
  return [
    step("edited", after, when, lineCounts(before, after)),
    ...remember(steps, before, when),
  ];
}

const step = (
  kind: StepKind,
  file: Doc,
  when: number,
  more: Partial<HistoryStep> = {},
): HistoryStep => ({ id: uid(), when, kind, file, ...more });

// Adds what changed between two states of the workspace's files.
export function record(
  steps: HistoryStep[],
  before: Doc[],
  after: Doc[],
  cause?: Cause,
  when = Date.now(),
): HistoryStep[] {
  const old = new Map(before.map((f) => [f.id, f]));
  const ids = new Set(after.map((f) => f.id));
  const names = new Set(after.filter((f) => !old.has(f.id)).map((f) => f.name));
  const start = steps;
  // Steps whose files are all still in the workspace, so many can share a line.
  const simple = new Map<StepKind, HistoryStep[]>();
  const add = (next: HistoryStep) =>
    simple.set(next.kind!, [...(simple.get(next.kind!) ?? []), next]);

  const replaced = new Set<string>();
  for (const file of before) {
    if (ids.has(file.id)) continue;
    const gone = names.has(file.name) ? "replaced" : "deleted";
    if (gone === "replaced") replaced.add(file.name);
    // What another device deleted must not push out the user's own snapshots.
    const keep = cause?.kind === "received" ? undefined : true;
    steps = [step(gone, file, when, { keep }), ...steps];
  }
  for (const file of after) {
    const previous = old.get(file.id);
    if (previous === file) continue;
    if (!previous) {
      if (replaced.has(file.name)) continue;
      add(step(cause?.kind ?? "created", file, when, { back: cause?.back }));
      continue;
    }
    const changed = !sameContents(previous, file);
    if (previous.name !== file.name) {
      if (changed) steps = remember(steps, previous, when);
      const moved = basename(previous.name) === basename(file.name);
      const detail = moved ? dirname(previous.name) : previous.name;
      add(step(moved ? "moved" : "renamed", file, when, { detail }));
    } else if (!changed) continue;
    else if (!cause) steps = edit(steps, previous, file, when);
    else {
      const { kind, ...more } = cause;
      const top = steps[0];
      // Looking through several lines in a row leaves one line. A run since
      // then changed the file object, and its outputs need a line.
      if (
        kind === "restored" &&
        top?.kind === "restored" &&
        top.file === previous
      )
        steps = steps.slice(1);
      else steps = remember(steps, previous, when, more.keep);
      const next = step(kind, file, when, {
        ...more,
        keep: undefined,
        ...lineCounts(previous, file),
      });
      if (kind === "received" || kind === "paths") add(next);
      else steps = [next, ...steps];
    }
  }
  for (const [kind, group] of simple) {
    if (group.length <= groupAbove) steps = [...group.toReversed(), ...steps];
    else {
      const { id, name } = group[0].file;
      const first = { id, name, source: "" };
      steps = [step(kind, first, when, { count: group.length }), ...steps];
    }
  }
  return steps === start ? start : trim(steps);
}

export const takeSnapshots = (
  steps: HistoryStep[],
  files: Doc[],
  when = Date.now(),
) =>
  trim(
    files.reduce(
      (all, file) => [step("snapshot", file, when, { keep: true }), ...all],
      steps,
    ),
  );

// The file that a line goes back in, or undefined if it no longer exists.
export const stepTarget = (files: Doc[], { file, kind }: HistoryStep) =>
  files.find((f) => f.id === file.id) ??
  // An imported file that replaced another one took its place.
  (kind === "replaced" ? files.find((f) => f.name === file.name) : undefined);

// `current` with the contents of a line. It keeps its name, because other files
// include it by that name. Cloning drops the runner's mark on outputs, which
// come from an earlier session now.
export function goBack(current: Doc, { file }: HistoryStep): Doc {
  const { source, format, bytes, cells, language } = structuredClone(file);
  const { executionMode } = current;
  return {
    id: current.id,
    name: current.name,
    source,
    ...(format && { format }),
    ...(bytes && { bytes }),
    ...(cells && { cells }),
    ...(language && { language }),
    ...(executionMode && { executionMode }),
  };
}

// The newest line that shows a file as it is now.
export const currentStep = (steps: HistoryStep[], file?: Doc) =>
  file &&
  steps.find(
    (s) =>
      !s.count &&
      s.kind !== "deleted" &&
      s.file.id === file.id &&
      sameContents(s.file, file),
  );

const titles: Record<StepKind, string> = {
  created: msg("Created <b>{file}</b>"),
  copied: msg("Added copy <b>{file}</b>"),
  imported: msg("Imported <b>{file}</b>"),
  received: msg("Received <b>{file}</b>"),
  edited: msg("Edited <b>{file}</b>"),
  formatted: msg("Formatted <b>{file}</b>"),
  symbol: msg("Renamed symbol in <b>{file}</b>"),
  paths: msg("Updated paths in <b>{file}</b>"),
  renamed: msg("Renamed <b>{file}</b>"),
  moved: msg("Moved <b>{file}</b>"),
  deleted: msg("Deleted <b>{file}</b>"),
  replaced: msg("Replaced <b>{file}</b>"),
  restored: msg("Restored <b>{file}</b>"),
  snapshot: msg("Snapshot of <b>{file}</b>"),
  start: msg("Before changes to <b>{file}</b>"),
};

// The title of a line, with <b> around the file it is about.
export const describeStep = ({ kind, count, file }: HistoryStep) => ({
  title: kind ? titles[kind] : msg("Saved version of <b>{file}</b>"),
  file: count
    ? plural(count, "{count} file", "{count} files")
    : basename(file.name),
});

export function stepDetail({ kind, detail, count, file }: HistoryStep) {
  if (count)
    return t("{files} and {more} more", {
      files: basename(file.name),
      more: count - 1,
    });
  if (kind === "renamed")
    return t("from {file}", { file: basename(detail ?? "") });
  if (kind === "moved")
    return t("from {folder} to {newFolder}", {
      folder: detail || t("the top folder"),
      newFolder: dirname(file.name) || t("the top folder"),
    });
  if (kind === "replaced") return t("by an imported file");
  return [
    dirname(file.name),
    kind === "received" ? t("from GitHub") : (detail ?? ""),
  ]
    .filter(Boolean)
    .join(" · ");
}
