import { copyDoc } from "./contents.ts";
import {
  allFolders,
  cell,
  validFolder,
  validPath,
  type Cell,
  type Doc,
  type Workspace,
  staleCell,
  unique,
} from "./model.ts";
import { editedCells } from "./notebook.ts";
import {
  isCodeFile,
  isSource,
  isNotebook,
  languageOf,
  notebookName,
  type Language,
} from "./language.ts";
import {
  basename,
  dirname,
  isInside,
  join,
  parents,
  splitExtension,
} from "./paths.ts";
import { t } from "./i18n/translate.ts";

// Pure workspace updates. Keep React and the DOM out of this module so that
// every rule here stays testable with plain `node --test`.

export const maxWorkspaceName = 48;
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// A folder outlives the files that leave it, so remember every folder that the
// files alone implied before the change.
function keepFolders(before: Workspace, after: Workspace): Workspace {
  const folders = allFolders({
    files: after.files,
    folders: [...allFolders(before), ...(after.folders ?? [])],
  });
  return folders.length ? { ...after, folders } : after;
}

const maxRecent = 20;

// Files deleted since they were opened are dropped here and by recentFiles.
function recentIds(w: Workspace, ids: string[]) {
  const existing = new Set(w.files.map((f) => f.id));
  return [...new Set(ids)].filter((id) => existing.has(id)).slice(0, maxRecent);
}

export const recentFiles = (w: Workspace, limit: number) =>
  (w.recent ?? [])
    .flatMap((id) => w.files.find((f) => f.id === id) ?? [])
    .slice(0, limit);

export function insertFile(w: Workspace, f: Doc): Workspace {
  const files = [...w.files, f];
  return {
    ...w,
    files,
    tabs: [...w.tabs, f.id],
    active: f.id,
    recent: recentIds({ ...w, files }, [f.id, ...(w.recent ?? [])]),
  };
}

export function patchDoc(
  w: Workspace,
  id: string,
  patch: (current: Doc) => Doc,
): Workspace {
  return {
    ...w,
    files: w.files.map((doc) => (doc.id === id ? patch(doc) : doc)),
  };
}

export function openTabs(w: Workspace, active: Doc, docs = [active]) {
  return {
    ...w,
    active: active.id,
    tabs: [...new Set([...w.tabs, ...docs.map((f) => f.id)])],
    recent: recentIds(w, [
      active.id,
      ...docs.map((f) => f.id),
      ...(w.recent ?? []),
    ]),
  };
}

// Closing the active tab moves to its nearest open neighbor on the left.
export function closeTabs(w: Workspace, docs: Doc[]): Workspace {
  const ids = new Set(docs.map((f) => f.id));
  const tabs = w.tabs.filter((id) => !ids.has(id));
  const active = ids.has(w.active)
    ? (w.tabs
        .slice(0, w.tabs.indexOf(w.active))
        .findLast((id) => !ids.has(id)) ??
      tabs[0] ??
      "")
    : w.active;
  // Tabs that were open from the start, or since before Clover kept this list,
  // are only noticed when they close.
  const recent = recentIds(w, [
    ...(w.recent ?? []),
    ...[w.active, ...w.tabs].filter((id) => ids.has(id)),
  ]);
  return { ...w, tabs, active, recent };
}

// Places tabs before the tab with the id `before`, or last when it is null. They
// keep their order and end up side by side.
export function moveTabs(
  w: Workspace,
  docs: Doc[],
  before: string | null,
): Workspace {
  const ids = new Set(docs.map((f) => f.id));
  const found = before === null ? -1 : w.tabs.indexOf(before);
  const at = found === -1 ? w.tabs.length : found;
  const stays = (id: string) => !ids.has(id);
  const tabs = [
    ...w.tabs.slice(0, at).filter(stays),
    ...w.tabs.filter((id) => ids.has(id)),
    ...w.tabs.slice(at).filter(stays),
  ];
  return tabs.every((id, i) => id === w.tabs[i]) ? w : { ...w, tabs };
}

// The `before` that moves tabs one place to the left or right.
export function nextTabPlace(
  w: Workspace,
  docs: Doc[],
  direction: "left" | "right",
): string | null {
  const places = docs.map((f) => w.tabs.indexOf(f.id));
  return direction === "left"
    ? w.tabs[Math.max(0, Math.min(...places) - 1)]
    : (w.tabs[Math.max(...places) + 2] ?? null);
}

export function deleteFiles(w: Workspace, docs: Doc[]): Workspace {
  const ids = new Set(docs.map((f) => f.id));
  return keepFolders(w, {
    ...closeTabs(w, docs),
    files: w.files.filter((f) => !ids.has(f.id)),
  });
}

export const filesInside = (w: Workspace, folder: string) =>
  w.files.filter((f) => isInside(f.name, folder));

export const addFolder = (w: Workspace, path: string): Workspace => ({
  ...w,
  folders: allFolders({ ...w, folders: [...(w.folders ?? []), path] }),
});

export function deleteFolder(w: Workspace, folder: string): Workspace {
  const next = deleteFiles(w, filesInside(w, folder));
  return {
    ...next,
    folders: next.folders?.filter(
      (path) => path !== folder && !isInside(path, folder),
    ),
  };
}

const movedPath = (path: string, from: string, to: string) =>
  path === from || isInside(path, from) ? to + path.slice(from.length) : path;

// Rename or move a folder with everything in it. Check folderProblem first.
export function renameFolder(
  w: Workspace,
  from: string,
  to: string,
): Workspace {
  const parent = dirname(from);
  return {
    ...w,
    files: w.files.map((f) =>
      isInside(f.name, from) ? { ...f, name: movedPath(f.name, from, to) } : f,
    ),
    folders: allFolders({
      files: [],
      folders: [
        ...allFolders(w).map((path) => movedPath(path, from, to)),
        ...(parent ? [parent] : []),
      ],
    }),
  };
}

// The extension of a notebook decides its language, so its results may be those
// of another one.
export function renameDoc(doc: Doc, name: string): Doc {
  if (!doc.cells || splitExtension(name)[1] === splitExtension(doc.name)[1])
    return { ...doc, name };
  const renamed = { ...doc, name, language: undefined };
  return languageOf(renamed) === languageOf(doc)
    ? renamed
    : { ...renamed, cells: doc.cells.map(staleCell) };
}

/** The free name that makes a .c file C++. */
export const cppName = (w: Workspace, doc: Doc) =>
  unique(doc.name.replace(/\.c$/, ".cpp"), w.files, w.folders);

/** A notebook with the name that puts it in this language. */
export function inLanguage(w: Workspace, doc: Doc, language: Language): Doc {
  const name = notebookName(doc.name, language);
  return {
    ...renameDoc(
      doc,
      name === doc.name ? name : unique(name, w.files, w.folders),
    ),
    language: undefined,
  };
}

export function renameFile(w: Workspace, id: string, name: string) {
  return keepFolders(
    w,
    patchDoc(w, id, (doc) => renameDoc(doc, name)),
  );
}

export function moveFiles(w: Workspace, docs: Doc[], folder: string) {
  const ids = new Set(docs.map((f) => f.id));
  return keepFolders(w, {
    ...w,
    files: w.files.map((f) =>
      ids.has(f.id) ? { ...f, name: join(folder, basename(f.name)) } : f,
    ),
  });
}

export function moveFilesProblem(w: Workspace, docs: Doc[], folder: string) {
  const ids = new Set(docs.map((f) => f.id));
  const taken = new Set(
    [
      ...w.files.filter((f) => !ids.has(f.id)).map((f) => f.name),
      ...allFolders(w),
    ].map((path) => path.toLowerCase()),
  );
  for (const doc of docs) {
    const path = join(folder, basename(doc.name));
    if (taken.has(path.toLowerCase()))
      return t("{name} already exists in {folder}.", {
        name: basename(doc.name),
        folder: folder || w.name,
      });
    taken.add(path.toLowerCase());
  }
}

// Copy a folder, possibly from an earlier state of the workspace, into `parent`.
export function copyFolder(
  w: Workspace,
  source: Pick<Workspace, "files" | "folders">,
  folder: string,
  parent: string,
) {
  const existing = [...allFolders(w), ...w.files.map((f) => f.name)];
  const wanted = join(parent, basename(folder));
  let target = wanted;
  for (let i = 2; existing.some((path) => sameName(path, target)); i++)
    target = wanted + "-" + i;
  if (!validFolder(target))
    throw Error(t("The copied folder's name is too long."));
  const files = source.files
    .filter((f) => isInside(f.name, folder))
    .map((f) => copyDoc(f, movedPath(f.name, folder, target)));
  const folders = allFolders(source)
    .filter((path) => path === folder || isInside(path, folder))
    .map((path) => movedPath(path, folder, target));
  // Add to the workspace as it is then: a run may have changed it meanwhile.
  const add = (current: Workspace): Workspace => ({
    ...current,
    files: [...current.files, ...files],
    folders: [...(current.folders ?? []), ...folders],
  });
  return { add, target };
}

// Reuse the spelling of folders that exist, so "Src/a.c" joins "src".
export function matchFolders(path: string, w: Workspace) {
  const existing = allFolders(w);
  return path.split("/").reduce((parent, part, i, parts) => {
    const next = join(parent, part);
    return i < parts.length - 1
      ? (existing.find((folder) => sameName(folder, next)) ?? next)
      : next;
  }, "");
}

// A file with one of these paths, which leaves no room for a folder there.
export const fileAt = (paths: string[], files: Doc[]) => {
  const wanted = new Set(paths.map((path) => path.toLowerCase()));
  return files.find((f) => wanted.has(f.name.toLowerCase()));
};

// `from` is the folder being renamed or moved, or undefined for a new one.
export function folderProblem(path: string, w: Workspace, from?: string) {
  if (!validFolder(path))
    return t(
      "Avoid < > : \" \\ | ? * and a dot or space at the end. A folder name can't end in a file extension such as .c.",
    );
  if (from !== undefined && isInside(path, from))
    return t("A folder can't be moved into itself.");
  if (allFolders(w).some((folder) => folder !== from && sameName(folder, path)))
    return t("This folder already exists.");
  const blocking = fileAt([...parents(path), path], w.files);
  if (blocking)
    return t("{name} is a file. Choose another name.", { name: blocking.name });
  if (
    from !== undefined &&
    ![
      ...filesInside(w, from).map((f) => dirname(f.name)),
      ...allFolders(w).filter((folder) => isInside(folder, from)),
    ].every((inner) => validFolder(movedPath(inner, from, path)))
  )
    return t("The path of a file in this folder would be too long.");
}

// Suggest a workspace name that no existing workspace uses.
export function freeWorkspaceName(name: string, taken: string[]) {
  let next = name;
  for (let i = 2; taken.some((other) => sameName(other, next)); i++)
    next = name.slice(0, maxWorkspaceName - 6) + " (" + i + ")";
  return next;
}

export function emptyWorkspace(name: string): Workspace {
  return { name, files: [], tabs: [], active: "" };
}

export function workspaceNameProblem(name: string, others: Workspace[]) {
  if (!name || name.length > maxWorkspaceName)
    return t("Choose a name up to {maxWorkspaceName} characters.", {
      maxWorkspaceName,
    });
  if (others.some((w) => sameName(w.name, name)))
    return t("This workspace name is already in use.");
}

// `target` is the file being renamed, or undefined for a new file.
export function fileNameProblem(name: string, w: Workspace, target?: Doc) {
  if (!validPath(name))
    return t(
      'Choose a shorter name without < > : " \\ | ? * or a dot or space at the end. Separate folders with /.',
    );
  const others = w.files.filter((f) => f.id !== target?.id);
  if (fileAt([name], others)) return t("This filename is already in use.");
  if (allFolders(w).some((folder) => sameName(folder, name)))
    return t("A folder already uses this name.");
  const blocking = fileAt(parents(name), w.files);
  if (blocking)
    return t("{name} is a file, so it can't hold others.", {
      name: blocking.name,
    });
  if (target?.cells && !isNotebook(name))
    return t("The name of a notebook ends in .ccnb for C or .cppcnb for C++.");
  if (target && !isNotebook(target.name) && isNotebook(name))
    return t("Only a notebook can use the extensions .ccnb and .cppcnb.");
}

// In C or C++. See languageOf for which of them.
export const isCSource = (file: Doc) =>
  !!file.cells || (!file.bytes && isCodeFile(file.name));

// `id` names the editor: a notebook cell, or the file itself.
export const isCEditor = (file: Doc, id: string) =>
  isCSource(file) && file.cells?.find((c) => c.id === id)?.kind !== "markdown";

export const isRunnable = (file?: Doc) =>
  !!file?.cells || (!!file && isSource(file.name) && !file.bytes);

export const isMarkdown = (file: Doc) =>
  !file.bytes && /\.(md|markdown)$/i.test(file.name);

const isMain = (name: string) => /^main\.(c|cpp|cc|cxx)$/.test(name);
// The file to show when a whole project opens: its program, if it has one.
export const startFile = (files: Doc[]) =>
  files.find((f) => isMain(f.name)) ??
  files.find((f) => isMain(basename(f.name))) ??
  files.findLast(isRunnable) ??
  files.at(-1);

// The path a program is compiled as. A notebook builds next to itself, so its
// includes are relative to its own folder like those of a source file.
export const programPath = (file: Doc) =>
  file.cells
    ? join(
        dirname(file.name),
        languageOf(file) === "c++" ? "notebook.cpp" : "notebook.c",
      )
    : file.name;

// Whether a recording of `recorded` still describes the current source.
export function sameSource(recorded: Doc, file: Doc) {
  return (
    recorded.id === file.id &&
    recorded.source === file.source &&
    languageOf(recorded) === languageOf(file) &&
    recorded.cells?.length === file.cells?.length &&
    !recorded.cells?.some(
      (c, i) =>
        c.id !== file.cells?.[i].id ||
        c.source !== file.cells[i].source ||
        c.kind !== file.cells[i].kind,
    )
  );
}

export const withCells = (file: Doc, next: Cell[]): Doc => ({
  ...file,
  cells: editedCells(file, next),
});

// Free mode can include a header in the selected C cell. Top to bottom mode
// always uses the first C cell so that later cells see the declarations.
export function prependLine(file: Doc, line: string, selected: string): Doc {
  if (!file.cells) return { ...file, source: line + "\n" + file.source };
  const current = file.cells.findIndex(
    (c) => c.id === selected && c.kind !== "markdown",
  );
  const i =
    current >= 0 && file.executionMode !== "top-to-bottom"
      ? current
      : file.cells.findIndex((c) => c.kind !== "markdown");
  if (i < 0) return withCells(file, [...file.cells, cell("code", line + "\n")]);
  const target = file.cells[i];
  return withCells(
    file,
    file.cells.with(i, { ...target, source: line + "\n" + target.source }),
  );
}
