import { test } from "node:test";
import assert from "node:assert/strict";
import { importPlan, readImport } from "../src/imports.ts";
import { newDoc } from "../src/model.ts";
test("replacement is case insensitive, keeps unrelated files, and does not mutate the source", async () => {
  const old = newDoc("Input.txt", "42"),
    other = newDoc("main.c");
  const w = {
    files: [old, other],
    tabs: [old.id, other.id],
    name: "one",
    active: old.id,
  };
  const batch = await readImport([
    new File(["7"], "input.txt"),
    new File(["8"], "input-2.txt"),
  ]);
  const result = importPlan(w, batch, "replace");
  assert.deepEqual(
    result.next.files.map((f) => f.name),
    ["main.c", "input.txt", "input-2.txt"],
  );
  assert.ok(!result.next.tabs.includes(old.id));
  assert.equal(result.next.files[1].source, "7");
  assert.deepEqual(
    importPlan(w, batch, "both").files.map((f) => f.name),
    ["input-3.txt", "input-2.txt"],
  );
  assert.equal(old.source, "42");
});

test("ZIPs with repeated paths cannot silently drop a file", async () => {
  const { zipSync, strToU8 } = await import("fflate");
  const zip = zipSync(
    { "a.c": strToU8("int a;"), "b.c": strToU8("int b;") },
    { level: 0 },
  );
  // ZIP writers require unique names. Make both directory records and the
  // corresponding local file names refer to the same entry.
  const bytes = Buffer.from(zip);
  for (
    let at = bytes.indexOf("b.c");
    at >= 0;
    at = bytes.indexOf("b.c", at + 3)
  )
    bytes.write("a.c", at);
  await assert.rejects(
    readImport([new File([bytes], "two.zip")]),
    /Duplicate ZIP path: a\.c/,
  );
});

test("reject a stored ZIP entry whose declared uncompressed size differs", async () => {
  const { zipSync, strToU8 } = await import("fflate");
  const bytes = Buffer.from(
    zipSync({ "one.c": strToU8("int x;") }, { level: 0 }),
  );
  const directory = bytes.indexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  bytes.writeUInt32LE(1, directory + 24);
  await assert.rejects(
    readImport([new File([bytes], "one.zip")]),
    /Invalid ZIP size for one\.c/,
  );
});
