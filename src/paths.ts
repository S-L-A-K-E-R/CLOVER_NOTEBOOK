// Workspace paths. A file's name is its path from the workspace root, such as
// "src/lib/list.c", always with "/" and never with a leading one.

export const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);

// The containing folder, or "" for the workspace root.
export const dirname = (path: string) =>
  path.slice(0, Math.max(0, path.lastIndexOf("/")));

export const join = (folder: string, name: string) =>
  folder ? folder + "/" + name : name;

export const isInside = (path: string, folder: string) =>
  !folder || path.startsWith(folder + "/");

// "list.c" gives ["list", ".c"]. Names such as "Makefile" and ".gitignore" have
// no extension, and a very long one is just part of the name.
export function splitExtension(name: string) {
  const dot = name.lastIndexOf(".");
  const end = dot > 0 && name.length - dot <= 20 ? dot : name.length;
  return [name.slice(0, end), name.slice(end)];
}

// Every folder above a path, outermost first: "a/b/c.h" gives "a", "a/b".
export function parents(path: string) {
  const result: string[] = [];
  for (let at = path.indexOf("/"); at >= 0; at = path.indexOf("/", at + 1))
    result.push(path.slice(0, at));
  return result;
}

// Resolve "." and "..". A ".." that would leave the workspace is kept, so the
// path matches nothing instead of silently pointing at a root file.
export function resolvePath(path: string) {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === ".." && parts.length && parts.at(-1) !== "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

// How a file in one folder writes the path of another file: from "src" to
// "include/list.h" gives "../include/list.h".
export function relativePath(folder: string, path: string) {
  const from = folder ? folder.split("/") : [];
  const to = path.split("/");
  let shared = 0;
  while (shared < from.length && from[shared] === to[shared]) shared++;
  return [...from.slice(shared).map(() => ".."), ...to.slice(shared)].join("/");
}

// Find a header like Clang does here: next to the including file first, then in
// the folders of the project (see project/projectOptions.ts), then from the
// workspace root (-I.) and in its include folder, which Clang searches
// too (see runtime/projectHeaders.ts).
export function resolveInclude<T>(
  headers: Map<string, T>,
  from: string,
  header: string,
  folders: string[] = [],
) {
  return (
    headers.get(resolvePath(join(dirname(from), header))) ??
    folders
      .map((folder) => headers.get(resolvePath(join(folder, header))))
      .find((found) => found !== undefined) ??
    headers.get(resolvePath(header)) ??
    headers.get(join("include", resolvePath(header)))
  );
}
