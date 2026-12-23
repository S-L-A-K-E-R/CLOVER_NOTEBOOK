import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { newDoc, type Workspace } from "../src/model.ts";
import {
  formatNewsDate,
  newestFirst,
  readFileName,
} from "../src/workbench/news/files.ts";
import {
  closeTabs,
  deleteFiles,
  insertFile,
  openTabs,
  recentFiles,
} from "../src/workspace.ts";

const [a, b, c] = ["a.c", "b.h", "c.txt"].map((name) => newDoc(name, ""));
const saved: Workspace = {
  name: "Test",
  files: [a, b, c],
  tabs: [a.id, b.id],
  active: b.id,
};
const names = (w: Workspace, limit = 10) =>
  recentFiles(w, limit).map((f) => f.name);

test("recent files start with the one opened last", () => {
  let w = openTabs(openTabs(saved, a), c);
  assert.deepEqual(names(w), ["c.txt", "a.c"]);
  w = openTabs(w, a);
  assert.deepEqual(names(w), ["a.c", "c.txt"]);
  assert.deepEqual(names(w, 1), ["a.c"]);
  assert.equal(names(insertFile(w, newDoc("new.c", "")))[0], "new.c");
});

test("a workspace saved without recent files lists the tabs it closes", () => {
  assert.deepEqual(names(saved), []);
  assert.deepEqual(names(closeTabs(saved, [a, b])), ["b.h", "a.c"]);
});

test("closing a tab keeps the order and deleting removes the file", () => {
  const w = openTabs(openTabs(saved, a), c);
  assert.deepEqual(names(closeTabs(w, [a])), ["c.txt", "a.c"]);
  assert.deepEqual(names(deleteFiles(w, [c])), ["a.c"]);
});

test("the list of recent files stays short", () => {
  let w = saved;
  for (let i = 0; i < 30; i++) w = insertFile(w, newDoc(`n${i}.c`, ""));
  assert.equal(w.recent?.length, 20);
});

const entries = new URL("../src/workbench/news/entries/", import.meta.url);
const inEntries = (ending: string) =>
  readdirSync(entries).filter((name) => name.endsWith(ending));

test("updates have valid dates and unique names", () => {
  const files = inEntries(".tsx").map(readFileName);
  for (const { date } of files)
    assert.equal(new Date(date).toISOString().slice(0, 10), date);
  assert.equal(new Set(files.map(({ id }) => id)).size, files.length);
  assert.throws(() => readFileName("./entries/glass.tsx"), /Name this update/);
});

test("updates are listed newest first", () => {
  assert.deepEqual(
    newestFirst([
      "./entries/2026-12-22-2100-sync.tsx",
      "./entries/2026-12-23-0143-glass.tsx",
      "./entries/2026-12-23-0057-animations.tsx",
    ]).map((path) => readFileName(path).id),
    ["glass", "animations", "sync"],
  );
  assert.equal(formatNewsDate("2026-12-01"), "December 1, 2026");
});

test("pictures of updates are small and all have the same size", () => {
  for (const name of inEntries(".webp")) {
    const bytes = readFileSync(new URL(name, entries));
    // The header of a WebP file with lossy compression.
    assert.equal(bytes.toString("latin1", 8, 16), "WEBPVP8 ", name);
    const side = (at: number) => bytes.readUInt16LE(at) & 0x3fff;
    assert.deepEqual([side(26), side(28)], [1200, 750], name);
    assert.ok(bytes.length < 80_000, `${name} has ${bytes.length} bytes`);
  }
});
