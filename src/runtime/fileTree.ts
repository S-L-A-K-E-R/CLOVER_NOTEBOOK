import { Directory, File } from "@bjorn3/browser_wasi_shim";
import { join, parents } from "../paths.ts";
import type { RunFile } from "./protocol.ts";

const maxFile = 4n * 1024n * 1024n;
const maxFiles = 50;

// The files a C program sees. Its working directory is the workspace root, so
// fopen("data/input.txt") works from any source file.
export function fileTree(files: RunFile[], folders: string[] = []) {
  const root = new Directory(new Map());
  const directories = new Map([["", root]]);
  function directory(path: string): Directory {
    const existing = directories.get(path);
    if (existing) return existing;
    const cut = path.lastIndexOf("/");
    const parent = directory(path.slice(0, Math.max(0, cut)));
    const created = new Directory(new Map());
    parent.contents.set(path.slice(cut + 1), created);
    directories.set(path, created);
    return created;
  }
  for (const path of folders) directory(path);
  for (const { path, data } of files)
    directory(parents(path).at(-1) ?? "").contents.set(
      path.slice(path.lastIndexOf("/") + 1),
      new File(data),
    );
  return root;
}

const sameBytes = (a: Uint8Array | undefined, b: Uint8Array) =>
  a?.length === b.length && a.every((byte, i) => byte === b[i]);

// Files the program created or changed, in every folder.
export function writtenFiles(root: Directory, before: RunFile[]) {
  const original = new Map(before.map((f) => [f.path, f.data]));
  const result: { name: string; data: Uint8Array }[] = [];
  function visit(directory: Directory, folder: string) {
    for (const [name, node] of directory.contents) {
      const path = join(folder, name);
      if (node instanceof Directory) visit(node, path);
      else if (
        node instanceof File &&
        node.size <= maxFile &&
        result.length < maxFiles &&
        !sameBytes(original.get(path), node.data)
      )
        result.push({ name: path, data: node.data });
    }
  }
  visit(root, "");
  return result;
}
