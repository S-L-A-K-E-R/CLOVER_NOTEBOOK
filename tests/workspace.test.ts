import assert from "node:assert/strict";
import test from "node:test";
import { cell, newDoc, type Doc, type Workspace } from "../src/model.ts";
import { languageOf } from "../src/language.ts";
import {
  closeTabs,
  deleteFiles,
  fileNameProblem,
  emptyWorkspace,
  inLanguage,
  insertFile,
  isCEditor,
  isRunnable,
  openTabs,
  prependLine,
  patchDoc,
  renameFile,
  sameSource,
  workspaceNameProblem,
} from "../src/workspace.ts";

const [a, b, c] = ["a.c", "b.h", "c.txt"].map((name) => newDoc(name, ""));
const workspace = (active: Doc, tabs = [a, b, c]): Workspace => ({
  name: "Test",
  files: [a, b, c],
  tabs: tabs.map((f) => f.id),
  active: active.id,
});
const notebook = (...cells: Doc["cells"] & {}): Doc => ({
  ...newDoc("n.ccnb"),
  cells,
});

test("closing the active tab moves to its left neighbor, then the first tab", () => {
  assert.equal(closeTabs(workspace(c), [c]).active, b.id);
  assert.equal(closeTabs(workspace(c), [b, c]).active, a.id);
  assert.equal(closeTabs(workspace(a), [a]).active, b.id);
  assert.equal(closeTabs(workspace(a), [a, b, c]).active, "");
  assert.equal(closeTabs(workspace(a), [b]).active, a.id);
});

test("closing keeps files and deleting removes them", () => {
  assert.deepEqual(closeTabs(workspace(a), [b]).files, [a, b, c]);
  const next = deleteFiles(workspace(b), [b]);
  assert.deepEqual(next.files, [a, c]);
  assert.deepEqual(next.tabs, [a.id, c.id]);
  assert.equal(next.active, a.id);
});

test("opening never repeats a tab and inserting activates the new file", () => {
  const opened = openTabs(workspace(a, [a]), b, [a, b]);
  assert.deepEqual(opened.tabs, [a.id, b.id]);
  assert.equal(opened.active, b.id);
  const added = newDoc("d.c", "");
  assert.equal(insertFile(workspace(a), added).active, added.id);
});

test("patching a file changes only that file", () => {
  const next = patchDoc(workspace(a), b.id, (doc) => ({
    ...doc,
    source: "int x;",
  }));
  assert.equal(next.files[0], a);
  assert.equal(next.files[1].source, "int x;");
});

test("file names must be valid, unique and keep the notebook extension", () => {
  const files = { ...workspace(a), files: [a, b, c] };
  assert.match(fileNameProblem("bad//name.c", files) ?? "", /shorter name/);
  assert.equal(fileNameProblem("folder/a.c", files), undefined);
  assert.match(fileNameProblem("A.C".toLowerCase(), files) ?? "", /in use/);
  assert.equal(fileNameProblem("a.c", files, a), undefined);
  assert.match(fileNameProblem("a.ccnb", files, a) ?? "", /\.ccnb/);
  assert.match(fileNameProblem("b.ccnb", files, a) ?? "", /Only a notebook/);
  assert.equal(fileNameProblem("new.c", files), undefined);
  assert.equal(fileNameProblem("Makefile", files), undefined);
});

test("workspace names are limited and unique without regard to case", () => {
  const others = [workspace(a)];
  assert.match(workspaceNameProblem("", others) ?? "", /48/);
  assert.match(workspaceNameProblem("x".repeat(49), others) ?? "", /48/);
  assert.match(workspaceNameProblem("TEST", others) ?? "", /in use/);
  assert.equal(workspaceNameProblem("Other", others), undefined);
});

test("C commands skip Markdown cells and plain text", () => {
  const text = cell("markdown", "# Hi"),
    code = cell("code", "");
  const doc = notebook(text, code);
  assert.equal(isCEditor(doc, text.id), false);
  assert.equal(isCEditor(doc, code.id), true);
  assert.equal(isCEditor(b, b.id), true);
  assert.equal(isCEditor(c, c.id), false);
  assert.deepEqual([doc, a, b, undefined].map(isRunnable), [
    true,
    true,
    false,
    false,
  ]);
});

test("an include goes to the selected C cell only in Free mode", () => {
  const cells = [
    cell("markdown", ""),
    cell("code", "one"),
    cell("code", "two"),
  ];
  const sources = (doc: Doc) => doc.cells?.map((x) => x.source);
  const free = notebook(...cells);
  assert.deepEqual(sources(prependLine(free, "#i", cells[2].id)), [
    "",
    "one",
    "#i\ntwo",
  ]);
  const ordered: Doc = { ...free, executionMode: "top-to-bottom" };
  assert.deepEqual(sources(prependLine(ordered, "#i", cells[2].id)), [
    "",
    "#i\none",
    "two",
  ]);
  assert.deepEqual(sources(prependLine(free, "#i", cells[0].id)), [
    "",
    "#i\none",
    "two",
  ]);
  assert.deepEqual(sources(prependLine(notebook(cells[0]), "#i", "")), [
    "",
    "#i\n",
  ]);
  assert.equal(prependLine({ ...a, source: "x" }, "#i", a.id).source, "#i\nx");
});

test("a recording matches until source, kind or order changes", () => {
  const one = cell("code", "1"),
    two = cell("code", "2");
  const doc = notebook(one, two);
  assert.equal(sameSource(doc, { ...doc, name: "renamed.ccnb" }), true);
  assert.equal(sameSource(doc, { ...doc, cells: [two, one] }), false);
  assert.equal(sameSource(doc, { ...doc, cells: [one] }), false);
  assert.equal(
    sameSource(doc, { ...doc, cells: [one, { ...two, source: "3" }] }),
    false,
  );
});

test("the extension of a notebook changes its language, and marks its results", () => {
  const notebook = newDoc("lab.ccnb");
  notebook.cells![0].output = { text: "1", series: [] };
  const w = {
    ...emptyWorkspace("Lab"),
    files: [notebook, newDoc("lab.cppcnb")],
  };
  const moved = renameFile(w, notebook.id, "sub/lab.ccnb").files[0];
  assert.equal(moved.cells![0].output!.stale, undefined);
  const renamed = renameFile(w, notebook.id, "other.cppcnb").files[0];
  assert.equal(languageOf(renamed), "c++");
  assert.equal(renamed.cells![0].output!.stale, true);
  assert.equal(inLanguage(w, notebook, "c++").name, "lab-2.cppcnb");
  // One of the first C++ notebooks, which says its language inside.
  const early = { ...notebook, language: "c++" as const };
  assert.equal(languageOf(early), "c++");
  assert.equal(languageOf(inLanguage(w, early, "c")), "c");
  assert.equal(inLanguage(w, early, "c").name, "lab.ccnb");
  assert.equal(fileNameProblem("a.cppcnb", w, notebook), undefined);
  assert.match(fileNameProblem("a.cpp", w, notebook) ?? "", /\.cppcnb/);
});
