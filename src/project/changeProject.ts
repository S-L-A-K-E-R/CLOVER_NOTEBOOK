import { newDoc, type Workspace } from "../model.ts";
import { dirname, parents, relativePath } from "../paths.ts";
import { isHeader } from "../language.ts";
import { deleteFiles, insertFile, patchDoc } from "../workspace.ts";
import type { BuildOptions } from "./buildOptions.ts";
import { projectOptions } from "./projectOptions.ts";
import { writeProjectFile } from "./projectFile.ts";

const same = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

const written = (from: string, folder: string) =>
  relativePath(from, folder).replace(/\/$/, "") || ".";

/**
 * The workspace with these settings for the programs around `program`. What the
 * build file says already is not written down, so that it is still followed.
 */
export function changeProject(
  w: Workspace,
  program: string,
  { include, defines }: BuildOptions,
): Workspace {
  const { build, path } = projectOptions(w.files, program);
  const doc = w.files.find((file) => file.name === path);
  const text = writeProjectFile(doc?.source ?? "", {
    include: same(include, build.include)
      ? undefined
      : include.map((folder) => written(dirname(path), folder)),
    defines: same(defines, build.defines) ? undefined : defines,
  });
  if (doc)
    return text
      ? patchDoc(w, doc.id, (current) => ({ ...current, source: text }))
      : deleteFiles(w, [doc]);
  if (!text) return w;
  // Stays in the background, because the user is in the middle of something else.
  const { files } = insertFile(w, newDoc(path, text));
  return { ...w, files };
}

/** The folders of a workspace that hold headers, and those above them. */
export function headerFolders(w: Workspace) {
  const direct = new Set<string>();
  const above = new Set<string>();
  for (const { name } of w.files) {
    if (!isHeader(name)) continue;
    direct.add(dirname(name));
    for (const folder of parents(dirname(name))) above.add(folder);
  }
  return [...new Set([...direct, ...above])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

/** The folders that would let a program find a header by this name. */
export function foldersWith(w: Workspace, header: string) {
  if (header.startsWith(".")) return [];
  return w.files
    .filter(({ name }) => name.endsWith("/" + header))
    .map(({ name }) => name.slice(0, -header.length - 1));
}
