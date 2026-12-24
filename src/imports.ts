import { docFromBytes } from "./contents.ts";
import { basename, dirname } from "./paths.ts";
import {
  allFolders,
  MAX_FILE,
  unique,
  validFolder,
  validName,
  validPath,
  type Doc,
  type Workspace,
} from "./model.ts";
import { fileAt, startFile } from "./workspace.ts";
import { t } from "./i18n/translate.ts";

export type ImportBatch = {
  files: Doc[];
  folders: string[];
  skipped: { path: string; reason: string }[];
  name: string;
  archive: boolean;
};
export type Destination = "separate" | "replace" | "both";
const key = (name: string) => name.toLowerCase();
const maxFiles = 1000;
// Data that tools leave in project archives. Report each place once instead of
// listing everything in it.
const toolData = /^(.*?\/)?(\.git|__MACOSX|\.DS_Store)(?=\/|$)/i;

// Stage the whole selection before touching the workspace. In particular,
// fflate returns an object keyed by path, which would hide repeated entries.
export async function readImport(
  input: File[],
  {
    // Files of a chosen folder have their path elsewhere.
    pathOf = (file: File) => file.name,
    // Leaves out files before they are read or counted.
    wanted = (_path: string): boolean => true,
  } = {},
): Promise<ImportBatch> {
  const files: Doc[] = [];
  const folders = new Set<string>();
  const skipped: ImportBatch["skipped"] = [];
  let total = 0,
    count = 0,
    archive = false;
  function reserve(bytes: number) {
    if (++count > maxFiles || (total += bytes) > 32 * MAX_FILE)
      throw Error(
        t("Import limit: {maxFiles} files, 128 MiB total.", { maxFiles }),
      );
  }
  function supported(path: string, bytes: number) {
    if (!wanted(path)) return false;
    const tool = path.match(toolData)?.[0];
    if (tool) {
      if (!skipped.some((s) => s.path === tool))
        skipped.push({ path: tool, reason: t("Not part of the project") });
      return false;
    }
    if (validPath(path)) {
      if (bytes <= MAX_FILE) return true;
      skipped.push({ path, reason: t("Larger than 4 MiB") });
      return false;
    }
    if (path.endsWith("/")) {
      // Archives can list folders on their own, which keeps empty ones.
      const folder = path.slice(0, -1);
      if (validFolder(folder) && folders.add(folder).size > 500)
        throw Error(t("Import limit: 500 folders."));
    } else
      skipped.push({
        path,
        reason: validName(basename(path))
          ? t("Unsupported folder name")
          : t("Unsupported filename"),
      });
    return false;
  }
  for (const file of input) {
    if (/\.zip$/i.test(file.name)) {
      archive = true;
      if (file.size > MAX_FILE * 8)
        throw Error(t("File too large: {name}", { name: file.name }));
      const { unzipSync } = await import("fflate");
      const sizes = new Map<string, number>();
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter({ name, originalSize, compression, size }) {
          if (!supported(name, originalSize)) return false;
          if (sizes.has(name))
            throw Error(
              t("Duplicate ZIP path: {name}. Import the files separately.", {
                name,
              }),
            );
          if (compression === 0 && size !== originalSize)
            throw Error(t("Invalid ZIP size for {name}", { name }));
          sizes.set(name, originalSize);
          reserve(originalSize);
          return true;
        },
      });
      for (const [name, bytes] of Object.entries(entries)) {
        if (bytes.length !== sizes.get(name))
          throw Error(t("Incomplete ZIP entry: {name}", { name }));
        files.push(docFromBytes(name, bytes));
      }
    } else if (supported(pathOf(file), file.size)) {
      reserve(file.size);
      files.push(
        docFromBytes(pathOf(file), new Uint8Array(await file.arrayBuffer())),
      );
    }
  }
  return {
    files,
    folders: [...folders],
    skipped,
    archive,
    name:
      input[0].name
        .replace(/\.[^.]+$/, "")
        .trim()
        .slice(0, 48) || t("Imported workspace"),
  };
}

export function importPlan(
  workspace: Workspace,
  batch: ImportBatch,
  destination: Destination,
) {
  const existing = new Map(workspace.files.map((f) => [key(f.name), f]));
  const conflicts = batch.files.flatMap((f) => existing.get(key(f.name)) ?? []);
  const repeated =
    new Set(batch.files.map((f) => key(f.name))).size !== batch.files.length;
  // Reserve incoming names too, so input.txt never steals input-2.txt.
  const taken = destination === "both" ? [...workspace.files] : [];
  // A folder can have the same name as an incoming file without extension.
  const folders = [
    ...allFolders(batch),
    ...(destination === "separate" ? [] : allFolders(workspace)),
  ];
  const folderKeys = new Set(folders.map(key));
  // The opposite has no safe automatic answer: a file where a folder must go.
  const blocking = fileAt(allFolders(batch), workspace.files);
  const files = batch.files.map((f) => {
    const name =
      folderKeys.has(key(f.name)) ||
      taken.some((doc) => key(doc.name) === key(f.name))
        ? unique(f.name, [...taken, ...batch.files], folders)
        : f.name;
    const next = name === f.name ? f : { ...f, name };
    taken.push(next);
    return next;
  });
  const removed = new Set(
    destination === "replace" ? conflicts.map((f) => f.id) : [],
  );
  const original =
    destination === "separate"
      ? []
      : workspace.files.filter((f) => !removed.has(f.id));
  const tabs =
    destination === "separate"
      ? []
      : workspace.tabs.filter((id) => !removed.has(id));
  // ZIP order is incidental. Open the program when data comes last.
  const active = startFile(files)?.id ?? "";
  // A project with folders can hold many files. Open its program, not all tabs.
  const opened =
    files.length > 20 || files.some((f) => dirname(f.name))
      ? [active]
      : files.map((f) => f.id);
  const next: Workspace = {
    ...(destination === "separate" ? undefined : workspace),
    name: destination === "separate" ? batch.name : workspace.name,
    files: [...original, ...files],
    folders: [
      ...((destination !== "separate" && workspace.folders) || []),
      ...batch.folders,
    ],
    tabs: [...tabs, ...opened],
    active,
  };
  return { next, files, conflicts, repeated, blocking };
}
