import { isNotebook } from "../language.ts";
import { docFromBytes } from "../contents.ts";
import {
  allFolders,
  maxName,
  unique,
  type Cell,
  type Doc,
  type SyncState,
  type Workspace,
} from "../model.ts";
import { basename, dirname, join, parents, splitExtension } from "../paths.ts";
import { deleteFiles, startFile, withCells, renameDoc } from "../workspace.ts";
import { sameBytes, syncedBytes, type Content } from "./content.ts";
import type { RemoteWorkspace } from "./remote.ts";

// Three-way merge by file. `base` is what both sides had after the last sync, so
// a side that still matches it has not changed. When both changed, nothing is
// dropped: an edit wins over a deletion, and two edits keep both files.

type Step = {
  path: string;
  // settle: both sides already agree. receive: take GitHub's side.
  // keep-both: add GitHub's version next to the local one.
  action: "settle" | "receive" | "keep-both";
  // The local file this step was decided on, or undefined if there was none.
  expected?: Uint8Array;
  // GitHub's version, or undefined if it is deleted there.
  sha?: string;
};
// Downloaded files, by hash.
export type Incoming = Map<string, Uint8Array>;

export function planMerge(
  local: Map<string, Content>,
  base: Record<string, string>,
  remote: Pick<RemoteWorkspace, "files" | "blocked">,
): Step[] {
  const steps: Step[] = [];
  const paths = new Set([
    ...local.keys(),
    ...Object.keys(base),
    ...remote.files.keys(),
  ]);
  for (const path of paths) {
    if (remote.blocked.has(path)) continue;
    const mine = local.get(path),
      theirs = remote.files.get(path),
      before = Object.hasOwn(base, path) ? base[path] : undefined;
    const step = { path, expected: mine?.bytes, sha: theirs };
    if (mine?.sha === theirs) {
      if (before !== theirs) steps.push({ ...step, action: "settle" });
    } else if (theirs === before) {
      // Only this device changed it. Sending needs no local step.
    } else if (mine?.sha === before || !mine)
      steps.push({ ...step, action: "receive" });
    else if (theirs !== undefined) steps.push({ ...step, action: "keep-both" });
    // Edited here and deleted there: keep the edit, and send it again.
    else steps.push({ ...step, action: "settle" });
  }
  return steps;
}

// Keep the ids and outputs of cells whose code did not change, so open editors
// and earlier results survive.
function receiveCells(old: Cell[], next: Cell[]) {
  const left = [...old];
  return next.map((cell) => {
    const at = left.findIndex(
      (c) => c.kind === cell.kind && c.source === cell.source,
    );
    return at < 0 ? { ...cell, output: undefined } : left.splice(at, 1)[0];
  });
}

function receiveDoc(doc: Doc, bytes: Uint8Array): Doc {
  const next = docFromBytes(doc.name, bytes);
  if (!doc.cells || !next.cells) return { ...next, id: doc.id };
  return {
    ...withCells(doc, receiveCells(doc.cells, next.cells)),
    executionMode: next.executionMode,
    language: next.language,
  };
}

// "src/list.c" becomes "src/list-github.c", within the length limit for names.
export function githubCopyName(path: string, files: Doc[]) {
  const [stem, extension] = splitExtension(basename(path));
  const mark = "-github";
  const copy =
    stem.slice(0, maxName - mark.length - extension.length) + mark + extension;
  return unique(join(dirname(path), copy), files);
}

export type Merged = {
  workspace: Workspace;
  received: string[];
  // Files both sides had changed, with the name given to GitHub's version.
  conflicts: { path: string; copy: string }[];
  // Files that got another name because theirs was taken.
  renamed: { from: string; to: string }[];
};

// Apply a plan to the workspace as it is now. The user may have typed since the
// plan was made: such files are skipped and merged by the next sync instead.
export function applyMerge(
  old: Workspace,
  {
    steps,
    remote,
    incoming,
    base,
    repository,
    combine,
  }: {
    steps: Step[];
    remote: RemoteWorkspace;
    incoming: Incoming;
    base: SyncState | undefined;
    repository: number;
    // Puts both versions in one file, if it can.
    combine?: (doc: Doc, theirs: Uint8Array) => Doc | undefined;
  },
): Merged {
  let w = old;
  const files = { ...base?.files };
  const received: string[] = [];
  const conflicts: Merged["conflicts"] = [];
  const renamed: Merged["renamed"] = [];
  const settle = (path: string, sha?: string) => {
    if (sha === undefined) delete files[path];
    else files[path] = sha;
  };
  const replace = (doc: Doc, next: Doc) => {
    w = { ...w, files: w.files.map((f) => (f === doc ? next : f)) };
  };
  const add = (path: string, bytes: Uint8Array) => {
    const name = unique(path, w.files);
    w = { ...w, files: [...w.files, docFromBytes(name, bytes)] };
    if (name !== path) renamed.push({ from: path, to: name });
    return name;
  };
  // A file that left one path and appeared at another was renamed or moved. Keep
  // the document, so that its tab stays open.
  const moved = new Set<Step>();
  for (const gone of steps) {
    if (gone.action !== "receive" || gone.sha !== undefined) continue;
    const doc = w.files.find((f) => f.name === gone.path);
    const target = steps.find(
      (step) =>
        step.action === "receive" &&
        step.expected === undefined &&
        step.sha === base?.files[gone.path] &&
        // Only a notebook can use its extensions, so this one is reopened.
        isNotebook(step.path) === isNotebook(gone.path) &&
        !moved.has(step) &&
        !w.files.some((f) => f.name.toLowerCase() === step.path.toLowerCase()),
    );
    if (!doc || !target || !sameBytes(syncedBytes(doc), gone.expected))
      continue;
    replace(doc, renameDoc(doc, target.path));
    settle(gone.path);
    settle(target.path, target.sha);
    received.push(target.path);
    moved.add(gone).add(target);
  }
  for (const step of steps) {
    if (moved.has(step)) continue;
    const { path, action, expected, sha } = step;
    if (action === "settle") {
      settle(path, sha);
      continue;
    }
    const doc = w.files.find((f) => f.name === path);
    const next = sha === undefined ? undefined : incoming.get(sha);
    if (action === "keep-both") {
      if (!doc) continue;
      const combined = combine?.(doc, next!);
      if (combined) {
        replace(doc, combined);
        received.push(path);
      } else {
        const copy = add(githubCopyName(path, w.files), next!);
        conflicts.push({ path, copy });
      }
    } else {
      if (!sameBytes(doc && syncedBytes(doc), expected)) continue;
      if (!next) w = deleteFiles(w, [doc!]);
      else if (doc) replace(doc, receiveDoc(doc, next));
      else add(path, next);
      received.push(path);
    }
    settle(path, sha);
  }

  const remoteFolders = allFolders({
    files: [...remote.files.keys()].map((name) => ({ name }) as Doc),
    folders: remote.folders,
  });
  const before = new Set(base?.folders);
  const mine = new Set(allFolders(old));
  const theirs = new Set(remoteFolders);
  const folders = allFolders({
    files: w.files,
    folders: [
      ...[...mine].filter((path) => theirs.has(path) || !before.has(path)),
      ...[...theirs].filter((path) => mine.has(path) || !before.has(path)),
    ],
  });
  if (folders.join("\n") !== (w.folders ?? []).join("\n"))
    w = { ...w, folders };
  // One side can have a file where the other has a folder. The folder keeps the
  // name, because it can hold many files.
  const reserved = [...folders, ...[...remote.blocked].flatMap(parents)];
  const reservedNames = new Set(reserved.map((path) => path.toLowerCase()));
  for (const doc of w.files) {
    if (!reservedNames.has(doc.name.toLowerCase())) continue;
    const to = unique(doc.name, w.files, reserved);
    renamed.push({ from: doc.name, to });
    replace(doc, { ...doc, name: to });
  }
  const name = base && w.name === base.name ? remote.name : w.name;
  if (name !== w.name) w = { ...w, name };
  if (received.length && !w.files.some((f) => f.id === w.active)) {
    const start = startFile(w.files);
    if (start) w = { ...w, active: start.id, tabs: [start.id] };
  }
  const sync: SyncState = {
    id: remote.id,
    repository,
    name: remote.name,
    folders: remoteFolders,
    files,
  };
  if (!sameState(w.sync, sync)) w = { ...w, sync };
  return { workspace: w, received, conflicts, renamed };
}

// Returning the same object when nothing changed avoids a pointless save.
export function sameState(a: SyncState | undefined, b: SyncState) {
  if (!a) return false;
  const names = Object.keys(a.files);
  return (
    a.id === b.id &&
    a.repository === b.repository &&
    a.name === b.name &&
    a.folders.join("\n") === b.folders.join("\n") &&
    names.length === Object.keys(b.files).length &&
    names.every((path) => a.files[path] === b.files[path])
  );
}
