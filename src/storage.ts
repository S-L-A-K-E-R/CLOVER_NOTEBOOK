import { upgradeDoc } from "./contents";
import type { HistoryStep } from "./history";
import sample from "./signals.ccnb?raw";
import {
  defaults,
  restoreCppStandard,
  restoreParameterHelp,
  restoreStandard,
  newDoc,
  uid,
  type Workspace,
  type Settings,
} from "./model";
import type { Connection } from "./sync/github";
import type { SignIn } from "./sync/signIn";
import { restoreLanguage } from "./i18n/languages.ts";
import { libraryId, type UserLibrary } from "./userLibraries/library";
import { restoreCodeFont } from "./codeFonts";
import { restoreGlassTransparency } from "./glassTransparency";
import { restoreMinimapLook } from "./minimap";
import { restoreMotionSpeed } from "./motionSpeed";
import { restorePrintOptions } from "./print/options";
import { isFull, makeRoom } from "./storageSpace";
import { systemScheme } from "./systemScheme";
import { defaultTheme, restoreTheme } from "./theme";
import { restoreStrictness } from "./strictness";
import { restoreZoom } from "./zoom";
import { t } from "./i18n/translate.ts";

// What a new browser starts with: example files in the Explorer and nothing
// open, so the start page is the first thing people see.
export function starter(): Workspace {
  const notebook = newDoc("signals.ccnb", sample);
  const main = newDoc("main.c");
  const header = newDoc(
    "utils.h",
    `#ifndef UTILS_H
#define UTILS_H

static inline double clamp(double x, double min, double max) {
    return x < min ? min : (x > max ? max : x);
}

#endif
`,
  );
  return {
    files: [notebook, main, header],
    tabs: [],
    active: "",
    name: t("My workspace"),
  };
}
/** The settings of a first visit. */
export const firstSettings = (): Settings => ({
  ...defaults,
  ...defaultTheme(systemScheme()),
});
export type Project = { workspace: Workspace; versions: HistoryStep[] };
export type Saved = Project & {
  settings: Settings;
  others?: Project[];
};
const upgradeProject = <T extends Project>(project: T): T => ({
  ...project,
  workspace: {
    ...project.workspace,
    files: project.workspace.files.map(upgradeDoc),
  },
  versions: project.versions.map((v) => ({ ...v, file: upgradeDoc(v.file) })),
});
let db: IDBDatabase | undefined;
let revision: string | undefined;
// Inactive projects change only on a switch or a sync. Keep them out of the hot
// autosave record, but commit both records under one revision check.
let inactive: Project[] | undefined;
export class StorageConflict extends Error {}
export async function restore(): Promise<Saved> {
  const opened = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("clover-notebook-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("workbench");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db = opened;
  const result = await new Promise<Saved | undefined>((resolve, reject) => {
    const store = opened.transaction("workbench").objectStore("workbench");
    const version = store.get("revision");
    version.onsuccess = () => {
      revision = version.result;
    };
    const projects = store.get("inactive");
    projects.onerror = () => reject(projects.error);
    const req = store.get("current");
    req.onsuccess = () => {
      inactive = projects.result;
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
  if (!result)
    return { workspace: starter(), settings: firstSettings(), versions: [] };
  const settings = {
    ...defaults,
    ...result.settings,
    ...restoreTheme(result.settings, systemScheme()),
  };
  settings.language = restoreLanguage(settings.language);
  settings.standard = restoreStandard(settings.standard);
  settings.cppStandard = restoreCppStandard(settings.cppStandard);
  settings.strictness = restoreStrictness(result.settings);
  settings.parameterHelp = restoreParameterHelp(settings.parameterHelp);
  // Who used Clover before it had a tour needs no welcome.
  settings.welcomed = result.settings.welcomed ?? true;
  settings.zoom = restoreZoom(settings.zoom);
  settings.motionSpeed = restoreMotionSpeed(settings.motionSpeed);
  settings.glassTransparency = restoreGlassTransparency(
    settings.glassTransparency,
  );
  settings.codeFont = restoreCodeFont(settings.codeFont);
  settings.minimapLook = restoreMinimapLook(settings.minimapLook);
  settings.print = restorePrintOptions(settings.print);
  return {
    ...upgradeProject(result),
    settings,
    others: (inactive ?? result.others)?.map(upgradeProject),
  };
}
// GitHub keys have records of their own, so they never travel with a workspace.
export const loadConnection = () => loadRecord<Connection>("github");
export const saveConnection = (connection?: Connection) =>
  saveRecord("github", connection);
// The keys that open repositories, apart from the one for sync.
export const loadRepositoryKeys = () => loadRecord<string[]>("github-keys");
export const saveRepositoryKeys = (keys: string[]) =>
  saveRecord("github-keys", keys.length ? keys : undefined);
// The tokens of a user who signed in with GitHub.
export const loadSignIn = () => loadRecord<SignIn>("github-sign-in");
export const saveSignIn = (signIn?: SignIn) =>
  saveRecord("github-sign-in", signIn);

// Libraries that the user added, a record each, so that two tabs can add some at
// the same time and a large one is not written again with every other change.
const libraryRecord = "library:";
export async function loadLibraries(): Promise<UserLibrary[]> {
  if (!db) return [];
  const store = db.transaction("workbench").objectStore("workbench");
  return new Promise((resolve, reject) => {
    const req = store.getAll(
      IDBKeyRange.bound(libraryRecord, libraryRecord + "\uffff"),
    );
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function saveLibrary(library: UserLibrary) {
  if (!db) throw Error("Storage is unavailable.");
  const write = () => saveRecord(libraryRecord + libraryId(library), library);
  await write().catch(async (error) => {
    if (!isFull(error) || !(await makeRoom())) throw error;
    await write();
  });
}
export const deleteLibrary = (library: UserLibrary) =>
  saveRecord(libraryRecord + libraryId(library), undefined);

// When Clover last asked the browser to keep the saved work.
export const loadAskedToKeep = () => loadRecord<number>("asked-to-keep");
export const saveAskedToKeep = (when: number) =>
  saveRecord("asked-to-keep", when);

async function loadRecord<T>(name: string): Promise<T | undefined> {
  if (!db) return;
  const store = db.transaction("workbench").objectStore("workbench");
  return new Promise((resolve, reject) => {
    const req = store.get(name);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function saveRecord(name: string, value: unknown) {
  if (!db) return;
  const tx = db.transaction("workbench", "readwrite");
  await new Promise<void>((resolve, reject) => {
    const store = tx.objectStore("workbench");
    if (value === undefined) store.delete(name);
    else store.put(value, name);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

/** What had to go to save the work, if anything. */
export type SaveCost = "downloads" | "history";
let latestSave = 0;
// A transaction that fails changes nothing, so the last save always survives.
// When space runs out, the newest work counts more than what can be downloaded
// again, and then more than the small steps of History.
export async function persist(data: Saved): Promise<SaveCost | undefined> {
  const save = ++latestSave;
  let full: unknown;
  const fits = async (attempt: Saved) => {
    // A later save has newer work. Never write this one over it.
    if (save !== latestSave) throw full;
    try {
      await write(attempt);
      return true;
    } catch (error) {
      if (!isFull(error)) throw error;
      full = error;
      return false;
    }
  };
  if (await fits(data)) return;
  if ((await makeRoom()) && (await fits(data))) return "downloads";
  // Snapshots and deleted files were promised to the user, so they stay.
  const versions = data.versions.filter((step) => step.keep || !step.kind);
  if (versions.length < data.versions.length)
    if (await fits({ ...data, versions })) return "history";
  throw full;
}
function write(data: Saved) {
  const open = db;
  if (!open) return Promise.reject(Error(t("Storage is unavailable.")));
  return new Promise<void>((resolve, reject) => {
    const tx = open.transaction("workbench", "readwrite");
    // Comparing inside the same read/write transaction prevents an older
    // browser tab from silently replacing a more recent workspace.
    const store = tx.objectStore("workbench");
    const next = uid();
    const version = store.get("revision");
    version.onsuccess = () => {
      if (version.result !== revision) {
        reject(new StorageConflict(t("A different tab saved newer changes.")));
        tx.abort();
        return;
      }
      const { others, ...active } = data;
      if (others !== inactive) store.put(others ?? [], "inactive");
      store.put(active, "current");
      store.put(next, "revision");
    };
    tx.oncomplete = () => {
      inactive = data.others;
      revision = next;
      resolve();
    };
    tx.onabort = () => reject(tx.error);
  });
}
