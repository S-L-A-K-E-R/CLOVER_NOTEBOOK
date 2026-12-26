import assert from "node:assert/strict";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { signatures } from "../src/editor/signatures.ts";
import {
  editedRows,
  folderStates,
  movedFolder,
  revealed,
  treeRows,
} from "../src/explorer.ts";
import { importPlan, readImport } from "../src/imports.ts";
import {
  allFolders,
  newDoc,
  unique,
  validFolder,
  validPath,
  type Workspace,
} from "../src/model.ts";
import { diagnostics } from "../src/notebook.ts";
import { resolveInclude, resolvePath } from "../src/paths.ts";
import { fileTree, writtenFiles } from "../src/runtime/fileTree.ts";
import {
  addFolder,
  copyFolder,
  deleteFiles,
  deleteFolder,
  folderProblem,
  matchFolders,
  moveFiles,
  moveFilesProblem,
  programPath,
  renameFile,
  renameFolder,
} from "../src/workspace.ts";

function workspace(names: string[], folders?: string[]): Workspace {
  const files = names.map((name) => newDoc(name, ""));
  return {
    name: "Test",
    files,
    tabs: files.map((f) => f.id),
    active: files[0]?.id ?? "",
    folders,
  };
}
const names = (w: Workspace) => w.files.map((f) => f.name);

test("paths accept folders and reject escapes, hidden and ambiguous names", () => {
  for (const path of ["main.c", "src/a.c", "a b/v1.2/x-y.h"])
    assert.ok(validPath(path), path);
  for (const path of [
    "/a.c",
    "../a.c",
    "a//b.c",
    "a/./b.c",
    "a/../b.c",
    ".git/a.c",
    "a\\b.c",
    "src/",
    "x.c/y.c",
    "__wasm_idle_build/a.c",
  ])
    assert.ok(!validPath(path), path);
  assert.ok(!validFolder("data.CSV"));
  assert.ok(!validFolder("trailing "));
  assert.ok(!validFolder(""));
});

test("a workspace saved before folders existed lists none, and files imply theirs", () => {
  assert.deepEqual(allFolders(workspace(["main.c"])), []);
  assert.deepEqual(allFolders(workspace(["a/b/c.h", "a/d.c"], ["e/f"])), [
    "a",
    "a/b",
    "e",
    "e/f",
  ]);
});

test("unique names stay in their folder", () => {
  const { files } = workspace(["src/a.c", "a.c"]);
  assert.equal(unique("src/a.c", files), "src/a-2.c");
  assert.equal(unique("lib/a.c", files), "lib/a.c");
});

test("folders survive their last file leaving", () => {
  const w = workspace(["src/a.c", "main.c"]);
  assert.deepEqual(allFolders(deleteFiles(w, [w.files[0]])), ["src"]);
  assert.deepEqual(allFolders(moveFiles(w, [w.files[0]], "")), ["src"]);
  assert.deepEqual(allFolders(renameFile(w, w.files[0].id, "lib/a.c")), [
    "lib",
    "src",
  ]);
});

test("renaming a folder moves everything in it and nothing else", () => {
  const w = workspace(["src/a.c", "src/lib/b.h", "src2/c.c"], ["src/empty"]);
  const next = renameFolder(w, "src", "app/code");
  assert.deepEqual(names(next), [
    "app/code/a.c",
    "app/code/lib/b.h",
    "src2/c.c",
  ]);
  assert.deepEqual(allFolders(next), [
    "app",
    "app/code",
    "app/code/empty",
    "app/code/lib",
    "src2",
  ]);
  assert.equal(next.files[0].id, w.files[0].id);
  // The folder it leaves stays, even when nothing else is in it.
  assert.deepEqual(
    allFolders(renameFolder(workspace(["a/b/x.c"]), "a/b", "b")),
    ["a", "b"],
  );
});

test("folder changes that would lose or hide files are refused", () => {
  const w = workspace(["src/a.c", "src/lib/b.h", "lib/c.h"]);
  assert.match(folderProblem("SRC", w) ?? "", /already exists/);
  assert.match(folderProblem("lib", w, "src/lib") ?? "", /already exists/);
  assert.match(folderProblem("src/lib/src", w, "src") ?? "", /itself/);
  assert.match(folderProblem("a.c", w) ?? "", /extension/);
  assert.equal(folderProblem("Src", w, "src"), undefined);
  assert.equal(folderProblem("source", w, "src"), undefined);
  const long = Array(3).fill("x".repeat(59)).join("/");
  assert.match(folderProblem(long, w, "src") ?? "", /too long/);
});

test("moving files refuses to overwrite one or merge two", () => {
  const w = workspace(["src/a.c", "a.c", "lib/A.c"]);
  assert.match(moveFilesProblem(w, [w.files[1]], "src") ?? "", /a\.c already/);
  assert.match(
    moveFilesProblem(w, [w.files[1], w.files[2]], "new") ?? "",
    /already/,
  );
  assert.equal(moveFilesProblem(w, [w.files[0]], "src"), undefined);
});

test("deleting a folder removes its contents but keeps its parent", () => {
  const w = workspace(["a/b/x.c", "a/b2/y.c"], ["a/b/empty"]);
  const next = deleteFolder(w, "a/b");
  assert.deepEqual(names(next), ["a/b2/y.c"]);
  assert.deepEqual(allFolders(next), ["a", "a/b2"]);
  assert.deepEqual(next.tabs, [w.files[1].id]);
  assert.deepEqual(allFolders(deleteFolder(workspace(["a/b/x.c"]), "a/b")), [
    "a",
  ]);
});

test("copying a folder picks a free name and new identities", () => {
  const w = workspace(["src/a.c", "src/lib/b.h"], ["src/empty"]);
  const { add, target } = copyFolder(w, w, "src", "");
  const next = add(w);
  assert.equal(target, "src-2");
  assert.deepEqual(names(next).slice(2), ["src-2/a.c", "src-2/lib/b.h"]);
  assert.ok(allFolders(next).includes("src-2/empty"));
  assert.notEqual(next.files[2].id, w.files[0].id);
  // Into itself is safe, because the source is read once.
  assert.deepEqual(names(copyFolder(w, w, "src", "src").add(w)).slice(2), [
    "src/src/a.c",
    "src/src/lib/b.h",
  ]);
});

test("typed folder names reuse the spelling that exists", () => {
  const w = workspace(["src/Lib/a.c"]);
  assert.equal(matchFolders("SRC/lib/b.c", w), "src/Lib/b.c");
  assert.equal(matchFolders("New/b.c", w), "New/b.c");
});

test("the tree shows folders first and hides what is inside closed ones", () => {
  const w = workspace(["z.c", "src/lib/b.h", "src/a.c", "a.c"], ["docs"]);
  const labels = (expanded: string[]) =>
    treeRows(w, new Set(expanded)).map(
      (row) =>
        " ".repeat(row.depth) +
        (row.type === "folder" ? row.path : row.doc.name),
    );
  assert.deepEqual(labels(["docs", "src", "src/lib"]), [
    "docs",
    "src",
    " src/lib",
    "  src/lib/b.h",
    " src/a.c",
    "a.c",
    "z.c",
  ]);
  assert.deepEqual(labels([]), ["docs", "src", "a.c", "z.c"]);
  assert.deepEqual(labels(["src/lib"]), labels([]));
  assert.deepEqual([...revealed(new Set(["docs"]), "src/lib/b.h")].sort(), [
    "docs",
    "src",
    "src/lib",
  ]);
});

test("a folder that gets another path stays open", () => {
  const open = new Set(["src", "src/lib", "src-2", "docs"]);
  assert.deepEqual(
    [...movedFolder(open, "src", "docs/code")],
    ["docs/code", "docs/code/lib", "src-2", "docs"],
  );
});

test("folder states count only the folders on show", () => {
  const w = workspace(["src/lib/b.h", "docs/a.md", "main.c"]);
  const states = (expanded: string[]) =>
    folderStates(treeRows(w, new Set(expanded)));
  assert.deepEqual(states(["docs", "src", "src/lib"]), {
    anyOpen: true,
    anyClosed: false,
  });
  assert.deepEqual(states(["docs", "src"]), { anyOpen: true, anyClosed: true });
  // src/lib is open, but hidden in src.
  assert.deepEqual(states(["src/lib"]), {
    anyOpen: false,
    anyClosed: true,
  });
  assert.deepEqual(folderStates(treeRows(workspace(["a.c"]), new Set())), {
    anyOpen: false,
    anyClosed: false,
  });
});

test("the tree sorts files by name, ignoring case and counting numbers", () => {
  const w = workspace(["b10.c", "Main.c", "b2.c", "src/z.c", "a.c", "src/B.c"]);
  assert.deepEqual(
    treeRows(w, new Set(["src"])).map((row) =>
      row.type === "folder" ? row.path : row.doc.name,
    ),
    ["src", "src/B.c", "src/z.c", "a.c", "b2.c", "b10.c", "Main.c"],
  );
  assert.equal(w.files[0].name, "b10.c");
});

test("includes resolve beside the file, then from the root and include, without escaping", () => {
  assert.equal(resolvePath("src/../include/./a.h"), "include/a.h");
  assert.equal(resolvePath("../a.h"), "../a.h");
  const headers = new Map(
    ["a.h", "src/a.h", "include/b.h", "lib/c.h"].map((path) => [path, path]),
  );
  assert.equal(resolveInclude(headers, "src/main.c", "a.h"), "src/a.h");
  assert.equal(resolveInclude(headers, "main.c", "a.h"), "a.h");
  assert.equal(
    resolveInclude(headers, "src/main.c", "../include/b.h"),
    "include/b.h",
  );
  assert.equal(
    resolveInclude(headers, "src/main.c", "include/b.h"),
    "include/b.h",
  );
  // Clang searches this folder too, but no other one.
  assert.equal(resolveInclude(headers, "src/main.c", "b.h"), "include/b.h");
  assert.equal(resolveInclude(headers, "src/main.c", "c.h"), undefined);
  assert.equal(resolveInclude(headers, "main.c", "../a.h"), undefined);
});

test("parameter hints follow includes from header to header", () => {
  const main = newDoc("src/main.c", '#include "../include/a.h"\n'),
    a = newDoc("include/a.h", '#include "deep/b.h"\n'),
    b = newDoc("include/deep/b.h", "int deep_call(int depth);\n");
  assert.ok(signatures(main, [main, a, b]).has("deep_call"));
});

test("diagnostics name the workspace file whatever way it was included", () => {
  const { problems } = diagnostics(
    "src/../include/a.h:3:1: error: one\n./b.h:1:2: warning: two\n",
  );
  assert.deepEqual(
    problems.map((p) => p.file),
    ["include/a.h", "b.h"],
  );
});

test("a notebook builds in its own folder", () => {
  assert.equal(programPath(newDoc("lab/one.ccnb")), "lab/notebook.c");
  assert.equal(programPath(newDoc("one.ccnb")), "notebook.c");
  assert.equal(programPath(newDoc("src/a.c")), "src/a.c");
});

test("programs see folders, and files written in them are reported by path", () => {
  const before = [
    { path: "data/in.txt", data: strToU8("1") },
    { path: "main.txt", data: strToU8("2") },
  ];
  const root = fileTree(before, ["data", "out/logs"]);
  assert.deepEqual([...root.contents.keys()].sort(), [
    "data",
    "main.txt",
    "out",
  ]);
  assert.deepEqual(writtenFiles(root, before), []);
  const changed = fileTree(
    [...before.slice(0, 1), { path: "out/logs/a.txt", data: strToU8("x") }],
    [],
  );
  assert.deepEqual(
    writtenFiles(changed, before).map((f) => f.name),
    ["out/logs/a.txt"],
  );
});

test("ZIP import keeps folders, opens the program and adds to existing folders", async () => {
  const zip = zipSync({
    "src/main.c": strToU8("int main(void){return 0;}"),
    "src/lib/a.h": strToU8(""),
    "empty/": new Uint8Array(),
    ".git/config.txt": strToU8(""),
    "../evil.c": strToU8(""),
  });
  const batch = await readImport([new File([zip as BlobPart], "p.zip")]);
  assert.deepEqual(
    batch.files.map((f) => f.name),
    ["src/main.c", "src/lib/a.h"],
  );
  assert.deepEqual(batch.folders, ["empty"]);
  assert.deepEqual(
    batch.skipped.map((s) => s.reason),
    ["Not part of the project", "Unsupported folder name"],
  );
  const w = addFolder(workspace(["src/main.c"]), "mine");
  const { next } = importPlan(w, batch, "both");
  assert.deepEqual(names(next), ["src/main.c", "src/main-2.c", "src/lib/a.h"]);
  assert.deepEqual(allFolders(next), ["empty", "mine", "src", "src/lib"]);
  assert.deepEqual(next.tabs, [w.files[0].id, next.files[1].id]);
  assert.deepEqual(allFolders(importPlan(w, batch, "separate").next), [
    "empty",
    "src",
    "src/lib",
  ]);
});

test("editing a file keeps the Explorer rows and shows its new state", () => {
  const w = workspace(["b.c", "src/a.c", "src/b10.c", "src/b9.c"]);
  const open = new Set(["src"]);
  const rows = treeRows(w, open);
  const edit = (change: Partial<(typeof w.files)[0]>) => ({
    ...w,
    files: w.files.with(1, { ...w.files[1], ...change }),
  });
  const edited = edit({ source: "int x;" });
  assert.deepEqual(editedRows(rows, w, edited), treeRows(edited, open));
  assert.equal(editedRows(rows, w, { ...w, active: "" }), rows);
  // Anything that changes the order or the folders needs a new list.
  assert.equal(editedRows(rows, w, edit({ name: "src/z.c" })), undefined);
  assert.equal(editedRows(rows, w, edit({ id: "other" })), undefined);
  assert.equal(editedRows(rows, w, { ...w, folders: ["empty"] }), undefined);
  assert.equal(
    editedRows(rows, w, { ...w, files: w.files.slice(1) }),
    undefined,
  );
});
