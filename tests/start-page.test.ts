import assert from "node:assert/strict";
import { test } from "node:test";
import { newDoc, type Workspace } from "../src/model.ts";
import { formatNewsDate, news } from "../src/news.ts";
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

test("news has valid dates, newest first, and unique titles", () => {
  const dates = news.map((entry) => entry.date);
  for (const date of dates)
    assert.equal(new Date(date).toISOString().slice(0, 10), date);
  assert.deepEqual(dates, dates.toSorted().reverse());
  assert.equal(new Set(news.map((entry) => entry.title)).size, news.length);
  assert.equal(formatNewsDate("2026-12-01"), "December 1, 2026");
});
