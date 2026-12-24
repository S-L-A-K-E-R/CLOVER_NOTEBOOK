import type { OpenedRepository, Workspace } from "../model.ts";
import { hashKind } from "../sync/blob.ts";
import { readContents } from "../sync/content.ts";
import { GitHubError, type Repository } from "../sync/github.ts";
import { readTree, replaces } from "../sync/tree.ts";
import { filesWithConflicts } from "./conflicts.ts";
import { t } from "../i18n/translate.ts";

export type Change = {
  path: string;
  kind: "added" | "changed" | "deleted" | "renamed";
  // The earlier path of a renamed file.
  from?: string;
  // Nothing for a deleted file.
  content?: Uint8Array;
  sha?: string;
};
type Base = Pick<OpenedRepository, "files" | "rewritten">;

// What a commit would contain: how the workspace differs from the branch as it
// was opened.
export async function listChanges(
  w: Workspace,
  opened: OpenedRepository,
  base: Base = opened,
): Promise<Change[]> {
  const contents = await readContents(w, hashKind(opened.commit));
  const has = (path: string) => Object.hasOwn(base.files, path);
  const deleted = Object.keys(base.files).filter((path) => !contents.has(path));
  const changes: Change[] = [];
  for (const [path, { bytes: content, sha }] of contents) {
    if (has(path)) {
      if (sha !== base.files[path] && sha !== base.rewritten[path])
        changes.push({ path, kind: "changed", content, sha });
      continue;
    }
    const from = deleted.findIndex(
      (old) => base.files[old] === sha || base.rewritten[old] === sha,
    );
    changes.push(
      from < 0
        ? { path, kind: "added", content, sha }
        : {
            path,
            kind: "renamed",
            from: deleted.splice(from, 1)[0],
            content,
            sha,
          },
    );
  }
  changes.push(...deleted.map((path): Change => ({ path, kind: "deleted" })));
  return changes.sort((a, b) => (a.path < b.path ? -1 : 1));
}

export type CommitText = { title: string; description: string };

// Git takes the first line as the title and the text after an empty line as the
// description.
export const commitMessage = ({ title, description }: CommitText) =>
  [title.trim(), description.trim()].filter(Boolean).join("\n\n");

// Save every change as one commit on the opened branch. Returns what the
// workspace is based on from then on.
export async function commitChanges(
  repository: Repository,
  w: Workspace,
  opened: OpenedRepository,
  message: string,
): Promise<OpenedRepository> {
  const [conflict] = filesWithConflicts(w.files);
  if (conflict)
    throw new GitHubError(
      "other",
      t(
        "{name} still has a conflict. Choose a version in the file, then commit.",
        { name: conflict.doc.name },
      ),
    );
  const head = await repository.head();
  const { files, blocked } = readTree(head.entries);
  if (head.commit !== opened.commit) await checkMoved(w, opened, files);
  const base: Base = {
    files: Object.fromEntries(files),
    // Still right only for files that are the same as when they were opened.
    rewritten: Object.fromEntries(
      Object.entries(opened.rewritten).filter(
        ([path]) => files.get(path) === opened.files[path],
      ),
    ),
  };
  const changes = await listChanges(w, opened, base);
  const clash = changes.find(
    ({ path, content }) => content && replaces(path, blocked),
  );
  if (clash)
    throw new GitHubError(
      "other",
      t(
        "{path} would replace a file on GitHub that Clover can't open. Rename it, then commit again.",
        { path: clash.path },
      ),
    );

  let commit = head.commit;
  // Nothing is left if an earlier commit arrived without Clover hearing of it.
  if (changes.length) {
    commit = await repository.commit(
      head,
      changes.flatMap(({ path, from, content }) => [
        ...(from ? [{ path: from }] : []),
        { path, from, content },
      ]),
      message,
    );
    for (const { path, from, sha } of changes) {
      for (const gone of [from, path])
        if (gone) {
          delete base.files[gone];
          delete base.rewritten[gone];
        }
      if (sha) base.files[path] = sha;
    }
  }
  return {
    ...opened,
    ...base,
    path: repository.connection.path,
    isPrivate: repository.connection.isPrivate ?? opened.isPrivate,
    commit,
    skipped: [...blocked],
  };
}

// The branch has newer commits. That is fine if they contain nothing this
// workspace doesn't have. Otherwise a commit from here could undo their work.
async function checkMoved(
  w: Workspace,
  opened: OpenedRepository,
  files: Map<string, string>,
) {
  const contents = await readContents(w, hashKind(opened.commit));
  const unseen = [...new Set([...files.keys(), ...Object.keys(opened.files)])]
    .filter((path) => {
      const theirs = files.get(path);
      return (
        theirs !== opened.files[path] && theirs !== contents.get(path)?.sha
      );
    })
    .sort();
  if (!unseen.length) return;
  const more = unseen.length > 3 ? ` and ${unseen.length - 3} more` : "";
  throw new GitHubError(
    "moved",
    `Someone changed ${opened.branch} on GitHub since you opened it: ${unseen.slice(0, 3).join(", ")}${more}. Nothing was committed. Get the changes first, then commit.`,
  );
}

// Record a commit in the workspace as it is now. The user may have typed since,
// which then counts as a new change.
export const recordCommit = (w: Workspace, next: OpenedRepository) =>
  w.repository?.id === next.id && w.repository.branch === next.branch
    ? { ...w, repository: next }
    : w;
