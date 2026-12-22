import {
  allFolders,
  decodeNotebook,
  newDoc,
  serialize,
  unique,
  type Cell,
  type Doc,
  type SyncState,
  type Workspace,
} from "../model.ts";
import { basename, dirname, join } from "../paths.ts";
import { deleteFiles, startFile, withCells } from "../workspace.ts";
import { blobSha, hashKind, type HashKind } from "./blob.ts";
import type { RemoteWorkspace } from "./remote.ts";

// Three-way merge by file. `base` is what both sides had after the last sync, so
// a side that still matches it has not changed. When both changed, nothing is
// dropped: an edit wins over a deletion, and two edits keep both files.

type Content = { text: string; sha: string };
// Documents are replaced, never modified, so each needs hashing only once.
const contents = new WeakMap<Doc, Content>();

// Notebook outputs stay on the device. They can be recreated by running, and
// would turn every run into a change to merge.
export const syncedText = (doc: Doc) => serialize(doc, false);

export async function readContents(w: Workspace, kind: HashKind) {
  const result = new Map<string, Content>();
  for (const doc of w.files) {
    let content = contents.get(doc);
    if (!content || hashKind(content.sha) !== kind) {
      const text = syncedText(doc);
      content = { text, sha: await blobSha(text, kind) };
      contents.set(doc, content);
    }
    result.set(doc.name, content);
  }
  return result;
}

type Step = {
  path: string;
  // settle: both sides already agree. receive: take GitHub's side.
  // keep-both: add GitHub's version next to the local one.
  action: "settle" | "receive" | "keep-both";
  // The local text this step was decided on, or undefined if there was no file.
  expected?: string;
  // GitHub's version, or undefined if it is deleted there.
  sha?: string;
};
export type Incoming = { sha: string; text: string };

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
    const step = { path, expected: mine?.text, sha: theirs };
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

export function receiveDoc(doc: Doc, text: string): Doc {
  if (!doc.cells) return { ...doc, source: text };
  const { cells, executionMode } = decodeNotebook(text);
  return {
    ...withCells(doc, receiveCells(doc.cells, cells)),
    executionMode,
  };
}

// "src/list.c" becomes "src/list-github.c", within the length limit for names.
export function githubCopyName(path: string, files: Doc[]) {
  const name = basename(path);
  const dot = name.lastIndexOf(".");
  const copy = name.slice(0, Math.min(dot, 75)) + "-github" + name.slice(dot);
  return unique(join(dirname(path), copy), files);
}

export type Merged = {
  workspace: Workspace;
  received: string[];
  // Files both sides had changed, with the name given to GitHub's version.
  conflicts: { path: string; copy: string }[];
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
  }: {
    steps: Step[];
    remote: RemoteWorkspace;
    incoming: Map<string, Incoming>;
    base: SyncState | undefined;
    repository: number;
  },
): Merged {
  let w = old;
  const files = { ...base?.files };
  const received: string[] = [];
  const conflicts: Merged["conflicts"] = [];
  const settle = (path: string, sha?: string) => {
    if (sha === undefined) delete files[path];
    else files[path] = sha;
  };
  const replace = (doc: Doc, next: Doc) => {
    w = { ...w, files: w.files.map((f) => (f === doc ? next : f)) };
  };
  const add = (path: string, text: string) => {
    const name = unique(path, w.files);
    w = { ...w, files: [...w.files, newDoc(name, text)] };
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
        !moved.has(step) &&
        !w.files.some((f) => f.name.toLowerCase() === step.path.toLowerCase()),
    );
    if (!doc || !target || syncedText(doc) !== gone.expected) continue;
    replace(doc, { ...doc, name: target.path });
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
    // GitHub's version can't be opened here, so leave both sides as they are.
    if (sha !== undefined && !next) continue;
    if (action === "keep-both") {
      if (!doc) continue;
      const copy = add(githubCopyName(path, w.files), next!.text);
      conflicts.push({ path, copy });
    } else {
      if ((doc && syncedText(doc)) !== expected) continue;
      if (!next) w = deleteFiles(w, [doc!]);
      else if (doc) replace(doc, receiveDoc(doc, next.text));
      else add(path, next.text);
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
  return { workspace: w, received, conflicts };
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
