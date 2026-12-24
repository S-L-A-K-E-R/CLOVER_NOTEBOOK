import { isNotebook } from "../language.ts";
import { docFromBytes } from "../contents.ts";
import type { OpenedRepository, Workspace } from "../model.ts";
import { parents } from "../paths.ts";
import { blobSha, hashKind } from "../sync/blob.ts";
import { readContents, syncedBytes } from "../sync/content.ts";
import { GitHubError, type Repository } from "../sync/github.ts";
import {
  applyMerge,
  planMerge,
  type Incoming,
  type Merged,
} from "../sync/merge.ts";
import type { RemoteWorkspace } from "../sync/remote.ts";
import { readTree } from "../sync/tree.ts";
import { filesWithConflicts } from "./conflicts.ts";
import { mergeDoc } from "./merge.ts";
import { t } from "../i18n/translate.ts";

export type PullReport = {
  // Everything that changed here, conflicts included.
  received: string[];
  // Both versions are kept as two files, because they can't be combined in one.
  copies: Merged["conflicts"];
  // Changed on one side and deleted on the other. The change wins.
  deletedThere: string[];
  deletedHere: string[];
};
export type Pull = {
  // The files it was made for. It is wrong for any others.
  files: Workspace["files"];
  apply: (w: Workspace) => Workspace;
  report: PullReport;
};

// Bring the newest commit of the branch into the workspace. The user's own
// changes stay uncommitted, now on top of that commit. Returns nothing if there
// is nothing new.
export async function pullChanges(
  repository: Repository,
  // The workspace as it is now. The user can type during the download.
  current: () => Workspace,
  opened: OpenedRepository,
  onProgress?: (done: number, total: number) => void,
): Promise<Pull | undefined> {
  const head = await repository.head();
  if (head.commit === opened.commit) return;
  const { files, blocked } = readTree(head.entries);
  const incoming: Incoming = new Map();
  for (;;) {
    const w = current();
    if (filesWithConflicts(w.files).length)
      throw new GitHubError(
        "other",
        t("Solve the conflicts you have first, then get the newer changes."),
      );
    const local = await readContents(w, hashKind(head.commit));
    // Clover's own way to write a notebook is not an edit.
    for (const [path, content] of local)
      if (content.sha === opened.rewritten[path])
        local.set(path, { ...content, sha: opened.files[path] });
    const steps = planMerge(local, opened.files, { files, blocked });
    const wanted = new Set(
      steps.flatMap(({ path, action, sha }) => [
        ...(sha && action !== "settle" ? [sha] : []),
        ...(action === "keep-both" && Object.hasOwn(opened.files, path)
          ? [opened.files[path]]
          : []),
      ]),
    );
    const missing = [...wanted].filter((sha) => !incoming.has(sha));
    let done = 0;
    const downloaded = await repository.readAll(missing, () =>
      onProgress?.(++done, missing.length),
    );
    for (const [sha, bytes] of downloaded) incoming.set(sha, bytes);
    const rewritten = await readRewritten(opened, files, incoming);
    if (current().files !== w.files) continue;

    const remote: RemoteWorkspace = {
      folder: "",
      id: "",
      name: w.name,
      folders: [],
      files,
      blocked,
    };
    const base = {
      id: "",
      repository: opened.id,
      name: w.name,
      folders: [...new Set(Object.keys(opened.files).flatMap(parents))],
      files: opened.files,
    };
    const merge = (old: Workspace) =>
      applyMerge(old, {
        steps,
        remote,
        incoming,
        base,
        repository: opened.id,
        combine: (doc, theirs) =>
          mergeDoc(doc, incoming.get(opened.files[doc.name]), theirs),
      });
    const next: OpenedRepository = {
      ...opened,
      path: repository.connection.path,
      branch: repository.connection.branch,
      isPrivate: repository.connection.isPrivate ?? opened.isPrivate,
      commit: head.commit,
      files: Object.fromEntries(files),
      rewritten,
      skipped: [...blocked],
    };
    const { received, conflicts } = merge(w);
    const both = steps.filter(({ path }) => Object.hasOwn(opened.files, path));
    return {
      files: w.files,
      apply(old) {
        // `sync` is for workspaces that are synced, which this one is not.
        const { sync: _, ...workspace } = merge(old).workspace;
        return { ...workspace, repository: next };
      },
      report: {
        received,
        copies: conflicts,
        deletedThere: both
          .filter(
            (step) => step.expected && !step.sha && step.action === "settle",
          )
          .map(({ path }) => path),
        deletedHere: both
          .filter((step) => !step.expected && step.sha)
          .map(({ path }) => path),
      },
    };
  }
}

// See `OpenedRepository.rewritten`.
async function readRewritten(
  opened: OpenedRepository,
  files: Map<string, string>,
  incoming: Incoming,
) {
  // A file that was moved on GitHub is not downloaded again.
  const known = new Map(
    Object.entries(opened.rewritten).map(([path, sha]) => [
      opened.files[path],
      sha,
    ]),
  );
  const rewritten: Record<string, string> = {};
  for (const [path, sha] of files) {
    if (!isNotebook(path)) continue;
    const bytes = incoming.get(sha);
    const written = bytes
      ? await blobSha(syncedBytes(docFromBytes(path, bytes)), hashKind(sha))
      : known.get(sha);
    if (written && written !== sha) rewritten[path] = written;
  }
  return rewritten;
}
