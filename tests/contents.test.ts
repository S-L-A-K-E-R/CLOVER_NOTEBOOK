import assert from "node:assert/strict";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import {
  copyDoc,
  docFromBytes,
  fileBytes,
  upgradeDoc,
} from "../src/contents.ts";
import { importPlan, readImport } from "../src/imports.ts";
import {
  MAX_FILE,
  newDoc,
  serialize,
  unique,
  validPath,
  type Workspace,
} from "../src/model.ts";
import { encodingName } from "../src/textFormat.ts";
import {
  copyFolder,
  fileNameProblem,
  folderProblem,
  isCSource,
  isRunnable,
  moveFilesProblem,
} from "../src/workspace.ts";

const bytes = (...values: number[]) => Uint8Array.from(values);
const latin = (text: string) => Uint8Array.from(Buffer.from(text, "latin1"));
const every = Uint8Array.from({ length: 256 }, (_, i) => i);
const workspace = (names: string[], folders?: string[]): Workspace => ({
  name: "Test",
  files: names.map((name) => newDoc(name, "")),
  tabs: [],
  active: "",
  folders,
});

test("opening and saving any file keeps every byte", () => {
  const files: Record<string, Uint8Array> = {
    empty: bytes(),
    unix: strToU8("a\nb\n"),
    windows: strToU8("a\r\nb\r\n"),
    "old mac": strToU8("a\rb\r"),
    mixed: strToU8("a\r\nb\nc\rd\r\r\n"),
    "byte order mark": strToU8("\uFEFFa\r\nb"),
    unicode: strToU8("é € 🍀\n"),
    latin: latin("// caf\xe9 \x80 \x81\r\nint x;\r\n"),
    "high bytes": every.slice(128),
    binary: every,
    "utf-16": bytes(0xff, 0xfe, 0x61, 0),
  };
  for (const [name, data] of Object.entries(files)) {
    const doc = docFromBytes("folder/" + name, data);
    assert.deepEqual(fileBytes(doc), data, name);
    assert.deepEqual(fileBytes(copyDoc(doc, "copy")), data, name + " copy");
    assert.ok(!doc.source.includes("\r"), name);
  }
});

test("editing a file keeps its line endings, byte order mark and encoding", () => {
  const edit = (data: Uint8Array, change: (source: string) => string) => {
    const doc = docFromBytes("a.txt", data);
    return fileBytes({ ...doc, source: change(doc.source) });
  };
  const add = (source: string) => source + "x\n";
  assert.deepEqual(
    edit(strToU8("\uFEFFa\r\n"), add),
    strToU8("\uFEFFa\r\nx\r\n"),
  );
  // Mixed line endings settle on the more common one.
  assert.deepEqual(
    edit(strToU8("a\r\nb\r\nc\n"), add),
    strToU8("a\r\nb\r\nc\r\nx\r\n"),
  );
  assert.deepEqual(edit(strToU8("a\r\nb\nc\n"), add), strToU8("a\nb\nc\nx\n"));
  assert.deepEqual(edit(latin("\xe9\n"), add), latin("\xe9\nx\n"));
  // Nothing is lost when a character does not exist in the old encoding.
  assert.deepEqual(
    edit(latin("\xe9\n"), (source) => source + "🍀"),
    strToU8("é\n🍀"),
  );
  assert.equal(
    encodingName(docFromBytes("a.c", latin("\xe9"))),
    "Windows-1252",
  );
});

test("binary files are never treated as C, whatever their name", () => {
  const doc = docFromBytes("main.c", every);
  assert.equal(doc.source, "");
  assert.ok(!isCSource(doc) && !isRunnable(doc));
  assert.ok(docFromBytes("notes.ccnb", every).bytes);
});

test("a damaged notebook opens as text and a valid one as cells", () => {
  const damaged = docFromBytes("a.ccnb", strToU8("<<<<<<< HEAD\n{}"));
  assert.equal(damaged.cells, undefined);
  assert.equal(damaged.source, "<<<<<<< HEAD\n{}");
  const saved = serialize(newDoc("b.ccnb"));
  assert.equal(
    docFromBytes("b.ccnb", strToU8("\uFEFF" + saved)).cells?.length,
    1,
  );
});

test("files saved with Windows line endings in their text are converted once", () => {
  const old = { id: "1", name: "a.c", source: "a\r\nb\r\n" };
  const doc = upgradeDoc(old);
  assert.equal(doc.source, "a\nb\n");
  assert.deepEqual(fileBytes(doc), strToU8(old.source));
  assert.equal(upgradeDoc(doc), doc);
});

test("any portable file name is valid", () => {
  for (const path of [
    "Makefile",
    ".gitignore",
    ".github/workflows/ci.yml",
    "src/café.c",
    "a+b (1).py",
    "@types/[id].tsx",
    "archive.tar.gz",
  ])
    assert.ok(validPath(path), path);
  for (const path of [
    "",
    ".",
    "..",
    "../a",
    "a/../b",
    "a:b",
    "a*",
    "tab\t",
    "end.",
    "end ",
    "-flag",
    ".git/config",
    ".clover.json",
    "x".repeat(95),
  ])
    assert.ok(!validPath(path), path);
  assert.ok(validPath("sub/.clover.json"));
});

test("copies of files without an extension get a readable free name", () => {
  const { files } = workspace(["Makefile", ".gitignore", "src/a.c"]);
  assert.equal(unique("Makefile", files), "Makefile-2");
  assert.equal(unique(".gitignore", files), ".gitignore-2");
  assert.equal(unique("src", files), "src-2");
  assert.equal(unique("docs", files, ["docs"]), "docs-2");
});

test("a file and a folder can never share a path", () => {
  const w = workspace(["build", "src/a.c", "src/docs"], ["docs"]);
  assert.match(fileNameProblem("SRC", w) ?? "", /folder already/);
  assert.match(fileNameProblem("build/a.c", w) ?? "", /is a file/);
  assert.match(folderProblem("Build", w) ?? "", /is a file/);
  assert.match(folderProblem("build/x", w) ?? "", /is a file/);
  assert.match(moveFilesProblem(w, [w.files[2]], "") ?? "", /already exists/);
  const nested = workspace(["lib/a.c", "x/lib"]);
  assert.equal(copyFolder(nested, nested, "lib", "x").target, "x/lib-2");
});

test("imports accept every type, and skip large files and tool data", async () => {
  const zip = zipSync({
    Makefile: strToU8("all:\r\n"),
    "img/logo.png": every,
    "big.bin": new Uint8Array(MAX_FILE + 1),
    ".git/HEAD": strToU8("ref"),
    ".git/config": strToU8("x"),
    "__MACOSX/._a": strToU8("x"),
  });
  const batch = await readImport([new File([zip as BlobPart], "p.zip")]);
  assert.deepEqual(
    batch.files.map((f) => f.name),
    ["Makefile", "img/logo.png"],
  );
  assert.deepEqual(fileBytes(batch.files[1]), every);
  assert.deepEqual(
    batch.skipped.map((s) => s.path),
    ["big.bin", ".git", "__MACOSX"],
  );
});

test("an import never puts a file and a folder on the same path", async () => {
  const load = async (files: Record<string, Uint8Array>) =>
    readImport([new File([zipSync(files) as BlobPart], "p.zip")]);
  const file = await load({ src: strToU8("x") });
  const w = workspace(["src/a.c", "build"]);
  assert.equal(importPlan(w, file, "both").files[0].name, "src-2");
  assert.equal(importPlan(w, file, "replace").files[0].name, "src-2");
  assert.equal(importPlan(w, file, "separate").files[0].name, "src");
  assert.equal(importPlan(w, file, "both").blocking, undefined);
  const folder = await load({ "build/out.txt": strToU8("x") });
  assert.equal(importPlan(w, folder, "both").blocking, w.files[1]);
});
