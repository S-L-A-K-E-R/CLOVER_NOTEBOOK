import {
  allFolders,
  MAX_FILE,
  uid,
  validFolder,
  validPath,
  type Workspace,
} from "../model.ts";
import { dirname, isInside, parents } from "../paths.ts";
import { GitHubError, type Repository, type TreeEntry } from "./github.ts";

// How workspaces look in the repository. Each one is a folder of ordinary files
// that people can read on GitHub, plus one small description:
//
//   My workspace/.clover.json
//   My workspace/main.c
//   My workspace/src/list.c
//
// Anything else in the repository is left alone.

export const description = ".clover.json";
const format = "clover-workspace";

export type RemoteWorkspace = {
  folder: string;
  id: string;
  name: string;
  folders: string[];
  descriptionSha?: string;
  // Git blob hash of each file, by path inside the workspace.
  files: Map<string, string>;
  // Paths Clover can't open. It must not mistake them for deleted files, or
  // replace them.
  blocked: Set<string>;
};

export function describe(id: string, name: string, w: Workspace) {
  // Git has no empty folders, so they are listed here.
  // Sort them the same way in every language, or devices would keep correcting
  // each other.
  const folders = allFolders(w)
    .filter((folder) => !w.files.some((f) => isInside(f.name, folder)))
    .sort((a, b) => (a < b ? -1 : 1));
  return (
    JSON.stringify({ format, version: 1, id, name, folders }, null, 2) + "\n"
  );
}

function parseDescription(source: string) {
  const data = JSON.parse(source);
  if (
    data?.format !== format ||
    data.version !== 1 ||
    typeof data.id !== "string" ||
    !/^[\w-]{1,64}$/.test(data.id) ||
    typeof data.name !== "string" ||
    !data.name.trim() ||
    !Array.isArray(data.folders)
  )
    throw Error("Unknown workspace description.");
  return {
    id: data.id as string,
    name: data.name.trim().slice(0, 48) as string,
    folders: (data.folders as unknown[]).filter(
      (folder): folder is string =>
        typeof folder === "string" && validFolder(folder),
    ),
  };
}

const isFile = (entry: TreeEntry) =>
  entry.type === "blob" &&
  (entry.mode === "100644" || entry.mode === "100755") &&
  (entry.size ?? 0) <= MAX_FILE;

export async function readWorkspaces(
  repository: Pick<Repository, "read">,
  entries: TreeEntry[],
) {
  const workspaces: RemoteWorkspace[] = [];
  // Folders someone copied on GitHub. Sync only the first of each.
  const copies: string[] = [];
  const found = entries.filter(
    (entry) =>
      entry.path.endsWith("/" + description) &&
      !dirname(entry.path).includes("/"),
  );
  for (const entry of found) {
    const folder = dirname(entry.path);
    const source = new TextDecoder().decode(await repository.read(entry.sha));
    let described;
    try {
      described = parseDescription(source);
    } catch {
      // Going on would upload this workspace a second time.
      throw new GitHubError(
        "other",
        `Clover can't read ${entry.path}. Reload to get the latest Clover, or restore that file on GitHub.`,
      );
    }
    if (workspaces.some((w) => w.id === described.id)) {
      copies.push(folder);
      continue;
    }
    const files = new Map<string, string>();
    const blocked = new Set<string>();
    const inside = entries
      .filter((item) => item.type !== "tree" && isInside(item.path, folder))
      .map((item) => ({ item, path: item.path.slice(folder.length + 1) }));
    // Clover treats Main.c and main.c as the same name. A file can't share its
    // name with a folder either.
    const taken = new Set(
      inside.flatMap(({ path }) =>
        parents(path).map((parent) => parent.toLowerCase()),
      ),
    );
    for (const { item, path } of inside) {
      if (path === description) continue;
      if (!validPath(path) || !isFile(item) || taken.has(path.toLowerCase()))
        blocked.add(path);
      else files.set(path, item.sha);
      taken.add(path.toLowerCase());
    }
    workspaces.push({
      ...described,
      folder,
      descriptionSha: entry.sha,
      files,
      blocked,
    });
  }
  return { workspaces, copies };
}

export function newRemote(
  w: Workspace,
  id: string | undefined,
  entries: TreeEntry[],
  reserved: string[],
): RemoteWorkspace {
  const taken = new Set(
    [...entries.map((entry) => entry.path.split("/")[0]), ...reserved].map(
      (name) => name.toLowerCase(),
    ),
  );
  const base =
    w.name
      .replace(/[^\p{L}\p{N} ()._-]+/gu, "-")
      .replace(/^[. -]+|[. -]+$/g, "") || "workspace";
  let folder = base;
  for (let i = 2; taken.has(folder.toLowerCase()); i++) folder = base + "-" + i;
  return {
    folder,
    id: id ?? uid(),
    name: w.name,
    folders: [],
    files: new Map(),
    blocked: new Set(),
  };
}
