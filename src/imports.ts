import { basename, dirname } from "./paths.ts";
import {
  MAX_FILE,
  newDoc,
  unique,
  validFolder,
  validName,
  validPath,
  type Doc,
  type Workspace,
} from "./model.ts";

export type ImportBatch = {
  files: Doc[];
  folders: string[];
  skipped: { path: string; reason: string }[];
  name: string;
  archive: boolean;
};
export type Destination = "separate" | "replace" | "both";
const key = (name: string) => name.toLowerCase();

// Stage the whole selection before touching the workspace. In particular,
// fflate returns an object keyed by path, which would hide repeated entries.
export async function readImport(input: File[]): Promise<ImportBatch> {
  const files: Doc[] = [];
  const folders = new Set<string>();
  const skipped: ImportBatch["skipped"] = [];
  let total = 0,
    count = 0,
    archive = false;
  function reserve(bytes: number) {
    if (++count > 150 || bytes > MAX_FILE || (total += bytes) > 32 * MAX_FILE)
      throw Error("Import limit: 150 files, 4 MiB each, 128 MiB total.");
  }
  function supported(path: string) {
    if (validPath(path)) return true;
    if (path.endsWith("/")) {
      // Archives can list folders on their own, which keeps empty ones.
      const folder = path.slice(0, -1);
      if (validFolder(folder) && folders.add(folder).size > 500)
        throw Error("Import limit: 500 folders.");
    } else
      skipped.push({
        path,
        reason: validName(basename(path))
          ? "Unsupported folder name"
          : "Unsupported filename",
      });
    return false;
  }
  function parse(name: string, bytes: Uint8Array) {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    files.push(newDoc(name, source));
  }
  for (const file of input) {
    if (/\.zip$/i.test(file.name)) {
      archive = true;
      if (file.size > MAX_FILE * 8) throw Error("File too large: " + file.name);
      const { unzipSync } = await import("fflate");
      const sizes = new Map<string, number>();
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter({ name, originalSize, compression, size }) {
          if (!supported(name)) return false;
          if (sizes.has(name))
            throw Error(
              "Duplicate ZIP path: " + name + ". Import the files separately.",
            );
          if (compression === 0 && size !== originalSize)
            throw Error("Invalid ZIP size for " + name);
          sizes.set(name, originalSize);
          reserve(originalSize);
          return true;
        },
      });
      for (const [name, bytes] of Object.entries(entries)) {
        if (bytes.length !== sizes.get(name))
          throw Error("Incomplete ZIP entry: " + name);
        parse(name, bytes);
      }
    } else if (supported(file.name)) {
      reserve(file.size);
      parse(file.name, new Uint8Array(await file.arrayBuffer()));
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
        .slice(0, 48) || "Imported workspace",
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
  const files = batch.files.map((f) => {
    const name = taken.some((doc) => key(doc.name) === key(f.name))
      ? unique(f.name, [...taken, ...batch.files])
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
  const program =
    files.find((f) => f.name === "main.c") ??
    files.find((f) => basename(f.name) === "main.c") ??
    files.findLast((f) => f.cells || f.name.endsWith(".c"));
  const active = program?.id ?? files.at(-1)?.id ?? "";
  // A project with folders can hold many files. Open its program, not all tabs.
  const opened = files.some((f) => dirname(f.name))
    ? [active]
    : files.map((f) => f.id);
  const next: Workspace = {
    name: destination === "separate" ? batch.name : workspace.name,
    files: [...original, ...files],
    folders: [
      ...((destination !== "separate" && workspace.folders) || []),
      ...batch.folders,
    ],
    tabs: [...tabs, ...opened],
    active,
  };
  return { next, files, conflicts, repeated };
}
