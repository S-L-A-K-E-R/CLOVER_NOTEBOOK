import assert from "node:assert/strict";
import test from "node:test";
import {
  newDoc,
  serialize,
  type OpenedRepository,
  type Workspace,
} from "../src/model.ts";
import {
  commitChanges,
  listChanges,
  recordCommit,
} from "../src/repositories/commit.ts";
import {
  filesWithConflicts,
  findConflicts,
} from "../src/repositories/conflicts.ts";
import { mergeItems, mergeText } from "../src/repositories/merge.ts";
import { openRepository } from "../src/repositories/open.ts";
import { pullChanges } from "../src/repositories/pull.ts";
import { findRepository, noKey, Repository } from "../src/sync/github.ts";
import {
  deleteFiles,
  insertFile,
  patchDoc,
  renameFile,
} from "../src/workspace.ts";
import { FakeGitHub } from "./fakeGitHub.ts";

type Opened = Workspace & { repository: OpenedRepository };

async function start(
  files: Record<string, string | Uint8Array>,
  token?: string,
) {
  const github = new FakeGitHub();
  github.isPrivate = false;
  await github.edit(files);
  token ??= github.token;
  const info = await findRepository(token, github.path, github.fetch);
  const session = new Repository(
    { token, ...info },
    (url, init) => github.fetch(url, init),
    "open",
  );
  let w = (await openRepository(session, info, [])) as Opened;
  return {
    github,
    get w() {
      return w;
    },
    change(edit: (w: Workspace) => Workspace) {
      w = edit(w) as Opened;
    },
    async pull() {
      const pull = await pullChanges(session, () => w, w.repository);
      if (pull) w = pull.apply(w) as Opened;
      return pull?.report;
    },
    async commit() {
      w = recordCommit(
        w,
        await commitChanges(session, w, w.repository, "Update"),
      ) as Opened;
    },
    changes: async () =>
      (await listChanges(w, w.repository)).map(
        ({ kind, path }) => `${kind} ${path}`,
      ),
    text: () =>
      Object.fromEntries(w.files.map((doc) => [doc.name, doc.source])),
  };
}
const write = (name: string, source: string) => (w: Workspace) =>
  patchDoc(w, w.files.find((f) => f.name === name)!.id, (doc) => ({
    ...doc,
    source,
  }));
const conflict = (mine: string, theirs: string) =>
  `<<<<<<< Your version\n${mine}======= GitHub’s version\n${theirs}>>>>>>> End of conflict\n`;

test("changes in different places are combined", () => {
  assert.equal(
    mergeText("1\n2\n3\n4\n5\n", "0\n1\n2\n3\n4\n5\n", "1\n2\n3\n4\nfive\n6\n"),
    "0\n1\n2\n3\n4\nfive\n6\n",
  );
  // Deleted on one side, and the same edit on both.
  assert.equal(
    mergeText("a\nb\nc\nd\ne\n", "a\nc\nd\nE\n", "a\nb\nc\nd\nE\n"),
    "a\nc\nd\nE\n",
  );
});

test("the same lines keep both versions, without what they share", () => {
  assert.equal(
    mergeText("a\nold\nz\n", "a\nx\nmine\nz\n", "a\nx\ntheirs\nz\n"),
    "a\nx\n" + conflict("mine\n", "theirs\n") + "z\n",
  );
  assert.equal(
    mergeText("a\nb\n", "a\nmine\n", "a\n"),
    "a\n" + conflict("mine\n", ""),
  );
  const [found] = findConflicts("a\n" + conflict("=======\n", "b\n"));
  assert.deepEqual(found, { start: 2, middle: 4, end: 6 });
  assert.deepEqual(findConflicts("<<<<<<< Your version\n"), []);
});

test("a merge never loses or invents a line", () => {
  let seed = 7;
  const random = (n: number) =>
    (seed = (seed * 1103515245 + 12345) % 2 ** 31) % n;
  const lines = (n: number) =>
    Array.from({ length: random(n) }, () => "abcd"[random(4)]);
  const longest = (a: string[], b: string[]) => {
    let before = new Array(b.length + 1).fill(0);
    for (const item of a) {
      const next = [0];
      b.forEach((other, j) =>
        next.push(
          item === other ? before[j] + 1 : Math.max(before[j + 1], next[j]),
        ),
      );
      before = next;
    }
    return before[b.length];
  };
  for (let round = 0; round < 3000; round++) {
    const [base, mine, theirs] = [lines(12), lines(12), lines(12)];
    const text = (a: string[]) => a.join("\n");
    assert.equal(mergeText(text(base), text(mine), text(base)), text(mine));
    assert.equal(mergeText(text(base), text(base), text(theirs)), text(theirs));
    const chunks = mergeItems(base, mine, theirs);
    for (const [side, whole] of [
      ["base", base],
      ["mine", mine],
      ["theirs", theirs],
    ] as const)
      assert.deepEqual(
        chunks.flatMap((chunk) => whole.slice(...chunk[side])),
        whole,
      );
    // Compared with itself on one side, the unchanged lines are the most possible.
    const kept = mergeItems(base, mine, base)
      .filter(({ base: [a, b], mine: [c, d] }) => {
        const same = b - a === d - c;
        return same && base.slice(a, b).join() === mine.slice(c, d).join();
      })
      .reduce((sum, { base: [a, b] }) => sum + b - a, 0);
    assert.equal(kept, longest(base, mine));
  }
});

test("large and very different files still merge", () => {
  const many = (mark: string) =>
    Array.from({ length: 20_000 }, (_, i) => mark + i).join("\n");
  assert.equal(findConflicts(mergeText("", many("a"), many("b"))).length, 1);
  assert.equal(mergeText(many("a"), many("a"), many("b")), many("b"));
});

test("getting changes keeps the user's own work on top", async () => {
  const project = await start({
    "main.c": "one\ntwo\nthree\nfour\n",
    "same.c": "same\n",
    "old.c": "old\n",
    "moved.c": "moved\n",
  });
  assert.equal(await project.pull(), undefined);
  project.change(write("main.c", "ONE\ntwo\nthree\nfour\n"));
  project.change((w) => insertFile(w, newDoc("mine.c", "mine\n")));
  project.change((w) => ({ ...w, folders: ["empty"] }));
  const id = project.w.files.find((f) => f.name === "moved.c")!.id;
  await project.github.edit({
    "main.c": "one\ntwo\nthree\nFOUR\n",
    "old.c": null,
    "moved.c": null,
    "src/moved.c": "moved\n",
    "new.c": "new\n",
  });
  // Without a merge, a commit would undo the work of others.
  await assert.rejects(project.commit(), /Get the changes first/);
  const report = await project.pull();
  assert.deepEqual(project.text(), {
    "main.c": "ONE\ntwo\nthree\nFOUR\n",
    "same.c": "same\n",
    "src/moved.c": "moved\n",
    "mine.c": "mine\n",
    "new.c": "new\n",
  });
  assert.deepEqual(report!.received.sort(), [
    "main.c",
    "new.c",
    "old.c",
    "src/moved.c",
  ]);
  assert.equal(project.w.files.find((f) => f.id === id)!.name, "src/moved.c");
  assert.deepEqual(project.w.folders, ["empty", "src"]);
  assert.equal(project.w.sync, undefined);
  assert.deepEqual(await project.changes(), ["changed main.c", "added mine.c"]);
  await project.commit();
  assert.deepEqual(await project.changes(), []);
  assert.equal(project.github.list()["main.c"], "ONE\ntwo\nthree\nFOUR\n");
});

test("a conflict must be solved before the next step", async () => {
  const project = await start({ "main.c": "a\nb\nc\n" });
  project.change(write("main.c", "a\nmine\nc\n"));
  await project.github.edit({ "main.c": "a\ntheirs\nc\n" });
  await project.pull();
  assert.equal(
    project.text()["main.c"],
    "a\n" + conflict("mine\n", "theirs\n") + "c\n",
  );
  assert.equal(filesWithConflicts(project.w.files)[0].line, 2);
  await assert.rejects(project.commit(), /still has a conflict/);
  await project.github.edit({ "main.c": "a\nagain\nc\n" });
  await assert.rejects(project.pull(), /Solve the conflicts/);
  project.change(write("main.c", "a\nboth\nc\n"));
  await assert.rejects(project.commit(), /Get the changes first/);
});

test("a change wins over a deletion, and pictures keep two files", async () => {
  const project = await start({
    "a.c": "a\n",
    "b.c": "b\n",
    "logo.png": Uint8Array.of(0, 1),
  });
  const find = (name: string) => project.w.files.find((f) => f.name === name)!;
  project.change(write("a.c", "mine\n"));
  project.change((w) => deleteFiles(w, [find("b.c")]));
  project.change((w) =>
    patchDoc(w, find("logo.png").id, (doc) => ({
      ...doc,
      bytes: Uint8Array.of(0, 2),
    })),
  );
  await project.github.edit({
    "a.c": null,
    "b.c": "theirs\n",
    "logo.png": Uint8Array.of(0, 3),
  });
  const report = (await project.pull())!;
  assert.deepEqual(report.deletedThere, ["a.c"]);
  assert.deepEqual(report.deletedHere, ["b.c"]);
  assert.deepEqual(report.copies, [
    { path: "logo.png", copy: "logo-github.png" },
  ]);
  assert.equal(find("a.c").source, "mine\n");
  assert.equal(find("b.c").source, "theirs\n");
  assert.deepEqual(find("logo.png").bytes, Uint8Array.of(0, 2));
  assert.deepEqual(find("logo-github.png").bytes, Uint8Array.of(0, 3));
  assert.deepEqual(await project.changes(), [
    "added a.c",
    "added logo-github.png",
    "changed logo.png",
  ]);
});

test("notebooks merge by cell, and keep outputs of cells that stay", async () => {
  const notebook = (...sources: string[]) =>
    serialize({
      ...newDoc("n.ccnb"),
      cells: sources.map((source, i) => ({
        id: String(i),
        kind: "code" as const,
        source,
        // GitHub's file has outputs, which Clover leaves out of commits.
        output: { text: "out " + source, series: [] },
      })),
    });
  const project = await start({ "n.ccnb": notebook("a", "b", "c", "d") });
  const cells = () => project.w.files[0].cells!;
  const edit = (index: number, source: string) =>
    project.change((w) =>
      patchDoc(w, w.files[0].id, (doc) => ({
        ...doc,
        cells: doc.cells!.map((cell, i) =>
          i === index ? { ...cell, source } : cell,
        ),
      })),
    );
  assert.deepEqual(await project.changes(), []);
  // Not edited here: simply the new version, and still no change afterwards.
  await project.github.edit({ "n.ccnb": notebook("a", "b", "c", "d", "e") });
  await project.pull();
  assert.deepEqual(await project.changes(), []);

  const before = cells();
  edit(0, "mine");
  await project.github.edit({ "n.ccnb": notebook("a", "b", "c", "D", "e") });
  await project.pull();
  assert.deepEqual(
    cells().map((cell) => cell.source),
    ["mine", "b", "c", "D", "e"],
  );
  assert.equal(cells()[1], before[1]);
  assert.deepEqual(await project.changes(), ["changed n.ccnb"]);

  await project.github.edit({
    "n.ccnb": notebook("theirs", "b", "c", "D", "e"),
  });
  await project.pull();
  assert.equal(cells()[0].source + "\n", conflict("mine\n", "theirs\n"));
  assert.equal(filesWithConflicts(project.w.files)[0].cell, cells()[0].id);
});

test("typing during the download is not lost", async () => {
  const project = await start({ "main.c": "a\nb\nc\n", "x.c": "x\n" });
  await project.github.edit({ "main.c": "a\nb\nC\n", "x.c": "X\n" });
  const fetcher = project.github.fetch;
  let typed = false;
  project.github.fetch = async (url, init) => {
    if (!typed && url.includes("blobs")) {
      typed = true;
      project.change(write("main.c", "A\nb\nc\n"));
      project.change((w) =>
        renameFile(w, w.files.find((f) => f.name === "x.c")!.id, "y.c"),
      );
    }
    return fetcher(url, init);
  };
  await project.pull();
  assert.deepEqual(project.text(), {
    "main.c": "A\nb\nC\n",
    "x.c": "X\n",
    "y.c": "x\n",
  });
});

test("changes arrive without a key too", async () => {
  const project = await start({ "main.c": "a\nb\nc\n" }, noKey);
  project.change(write("main.c", "A\nb\nc\n"));
  await project.github.edit({ "main.c": "a\nb\nC\n" });
  await project.pull();
  assert.equal(project.text()["main.c"], "A\nb\nC\n");
});
