import { MAX_FILE, validPath } from "../model.ts";
import { isInside, parents } from "../paths.ts";
import type { TreeEntry } from "./github.ts";

const isFile = (entry: TreeEntry) =>
  entry.type === "blob" &&
  (entry.mode === "100644" || entry.mode === "100755") &&
  (entry.size ?? 0) <= MAX_FILE;

// Sort the files of a repository, or of one folder in it, into those Clover can
// open, with their hashes, and the paths it has to leave alone.
export function readTree(entries: TreeEntry[]) {
  const files = new Map<string, string>();
  const blocked = new Set<string>();
  const items = entries.filter((entry) => entry.type !== "tree");
  // Clover treats Main.c and main.c as the same name. A file can't share its
  // name with a folder either.
  const taken = new Set(
    items.flatMap(({ path }) =>
      parents(path).map((parent) => parent.toLowerCase()),
    ),
  );
  for (const entry of items) {
    const { path } = entry;
    if (!validPath(path) || !isFile(entry) || taken.has(path.toLowerCase()))
      blocked.add(path);
    else files.set(path, entry.sha);
    taken.add(path.toLowerCase());
  }
  return { files, blocked };
}

// Whether saving a file here would replace one that Clover can't open.
export const replaces = (path: string, blocked: Iterable<string>) =>
  [...blocked].some(
    (other) => other === path || isInside(other, path) || isInside(path, other),
  );
