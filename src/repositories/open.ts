import { docFromBytes } from "../contents.ts";
import type { Workspace } from "../model.ts";
import { basename } from "../paths.ts";
import { hashKind } from "../sync/blob.ts";
import { readContents } from "../sync/content.ts";
import {
  GitHubError,
  type Repository,
  type RepositoryInfo,
} from "../sync/github.ts";
import { readTree } from "../sync/tree.ts";
import {
  freeWorkspaceName,
  maxWorkspaceName,
  startFile,
} from "../workspace.ts";
import { t } from "../i18n/translate.ts";

// The same limits as for an imported project.
const maxFiles = 1000;
const maxBytes = 128 * 1024 * 1024;

// Turn the latest commit of a branch into a new workspace. `known` holds files
// that need no download, by hash.
export async function openRepository(
  repository: Repository,
  { isPrivate }: Pick<RepositoryInfo, "isPrivate">,
  takenNames: string[],
  onProgress: (done: number, total: number) => void = () => {},
  known: Map<string, Uint8Array> = new Map(),
): Promise<Workspace> {
  const head = await repository.head();
  const { files, blocked } = readTree(head.entries);
  const bytes = head.entries
    .filter((entry) => files.has(entry.path))
    .reduce((sum, entry) => sum + (entry.size ?? 0), 0);
  if (files.size > maxFiles || bytes > maxBytes)
    throw new GitHubError(
      "other",
      t(
        "This repository is too large. Clover opens up to {maxFiles} files and 128 MiB, and it has {count} files and {size} MiB.",
        { maxFiles, count: files.size, size: Math.ceil(bytes / 1024 / 1024) },
      ),
    );
  const missing = new Set([...files.values()].filter((sha) => !known.has(sha)));
  const total = missing.size;
  let done = 0;
  onProgress(done, total);
  const downloaded = await repository.readAll(missing, () =>
    onProgress(++done, total),
  );

  const { repository: id, path, branch } = repository.connection;
  const docs = [...files].map(([name, sha]) =>
    docFromBytes(name, downloaded.get(sha) ?? known.get(sha)!),
  );
  const start = startFile(docs);
  const workspace: Workspace = {
    name: freeWorkspaceName(
      basename(path).slice(0, maxWorkspaceName),
      takenNames,
    ),
    files: docs,
    tabs: start ? [start.id] : [],
    active: start?.id ?? "",
  };
  const rewritten: Record<string, string> = {};
  const written = await readContents(workspace, hashKind(head.commit));
  for (const [name, { sha }] of written)
    if (sha !== files.get(name)) rewritten[name] = sha;
  return {
    ...workspace,
    repository: {
      id,
      path,
      branch,
      isPrivate,
      commit: head.commit,
      files: Object.fromEntries(files),
      rewritten,
      skipped: [...blocked],
    },
  };
}
