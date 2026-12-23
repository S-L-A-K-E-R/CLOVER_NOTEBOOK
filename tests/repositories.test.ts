import assert from "node:assert/strict";
import test from "node:test";
import { docFromBytes, fileBytes } from "../src/contents.ts";
import {
  MAX_FILE,
  newDoc,
  serialize,
  type OpenedRepository,
  type Workspace,
} from "../src/model.ts";
import {
  commitChanges,
  commitMessage,
  listChanges,
  recordCommit,
} from "../src/repositories/commit.ts";
import { listAll, withKeys } from "../src/repositories/keys.ts";
import { readLink } from "../src/repositories/link.ts";
import { openRepository } from "../src/repositories/open.ts";
import {
  findRepository,
  GitHubError,
  noKey,
  Repository,
} from "../src/sync/github.ts";
import {
  deleteFiles,
  insertFile,
  patchDoc,
  renameFile,
} from "../src/workspace.ts";
import { FakeGitHub } from "./fakeGitHub.ts";

type Opened = Workspace & { repository: OpenedRepository };

async function project(files: Record<string, string | Uint8Array>) {
  const github = new FakeGitHub();
  github.path = "ada/engine";
  github.isPrivate = false;
  await github.edit(files);
  return github;
}
async function open(
  github: FakeGitHub,
  taken: string[] = [],
  token = github.token,
) {
  const { path } = github;
  const info = await findRepository(token, path, github.fetch);
  const session = new Repository({ token, ...info }, github.fetch, "open");
  const w = (await openRepository(session, info, taken)) as Opened;
  return {
    session,
    w,
    changes: (now: Workspace = w) => listChanges(now, now.repository!),
    async commit(now: Workspace, message = "Update") {
      const next = await commitChanges(session, now, now.repository!, message);
      return recordCommit(now, next) as Opened;
    },
  };
}
const find = (w: Workspace, name: string) =>
  w.files.find((f) => f.name === name)!;
const write = (w: Workspace, name: string, source: string) =>
  patchDoc(w, find(w, name).id, (doc) => ({ ...doc, source }));
const remove = (w: Workspace, name: string) => deleteFiles(w, [find(w, name)]);

test("a repository opens as a workspace without any changes", async () => {
  const picture = Uint8Array.from({ length: 256 }, (_, i) => i);
  const windows = new TextEncoder().encode("one\r\ntwo\r\n");
  const github = await project({
    "README.md": "# Engine\n",
    "src/main.c": "int main(void) {}\n",
    "logo.png": picture,
    "notes.txt": windows,
    "large.bin": "x".repeat(MAX_FILE + 1),
  });
  const before = github.head;
  const { w, changes } = await open(github, ["engine"]);
  assert.equal(w.name, "engine (2)");
  assert.equal(find(w, "src/main.c").id, w.active);
  assert.deepEqual(fileBytes(find(w, "logo.png")), picture);
  assert.deepEqual(fileBytes(find(w, "notes.txt")), windows);
  assert.deepEqual(w.repository.skipped, ["large.bin"]);
  assert.deepEqual(await changes(), []);
  assert.equal(github.head, before);
});

test("one commit holds every kind of change and leaves the rest alone", async () => {
  const github = await project({
    "a.c": "a",
    "b.c": "b",
    "build.sh": "make\n",
    "old.c": "same text",
    "large.bin": "x".repeat(MAX_FILE + 1),
  });
  github.modes.set("build.sh", "100755");
  const { w, changes, commit } = await open(github);
  let now: Workspace = write(w, "a.c", "a2");
  now = remove(now, "b.c");
  now = renameFile(now, find(now, "old.c").id, "lib/new.c");
  now = renameFile(now, find(now, "build.sh").id, "tools/build.sh");
  now = insertFile(now, newDoc("c.c", "c"));
  assert.deepEqual(
    (await changes(now)).map(({ kind, path, from }) => [kind, path, from]),
    [
      ["changed", "a.c", undefined],
      ["deleted", "b.c", undefined],
      ["added", "c.c", undefined],
      ["renamed", "lib/new.c", "old.c"],
      ["renamed", "tools/build.sh", "build.sh"],
    ],
  );
  const parent = github.head!;
  const committed = await commit(now, "Reorganize");
  assert.deepEqual(github.commits.get(github.head!)!.parents, [parent]);
  assert.deepEqual(Object.keys(github.list()), [
    "a.c",
    "c.c",
    "large.bin",
    "lib/new.c",
    "tools/build.sh",
  ]);
  assert.equal(github.modes.get("tools/build.sh"), "100755");
  assert.deepEqual(await changes(committed), []);
  // A second commit continues from the first.
  await commit(write(committed, "a.c", "a3"));
  assert.equal(github.list()["a.c"], "a3");
});

test("typing during a commit counts as a new change", async () => {
  const github = await project({ "a.c": "1" });
  const { w, session, changes } = await open(github);
  const sent = write(w, "a.c", "2");
  const next = await commitChanges(session, sent, w.repository, "Two");
  const now = recordCommit(write(sent, "a.c", "3"), next);
  assert.equal(github.list()["a.c"], "2");
  assert.deepEqual(
    (await changes(now)).map(({ path }) => path),
    ["a.c"],
  );
});

test("newer work on GitHub is never undone", async () => {
  const github = await project({ "a.c": "1", "b.c": "1" });
  const { w, commit } = await open(github);
  await github.edit({ "b.c": "theirs", "new.c": "theirs" });
  const before = github.head;
  await assert.rejects(
    commit(write(w, "a.c", "mine")),
    (error: GitHubError) =>
      error.failure === "moved" && /b\.c, new\.c\./.test(error.message),
  );
  assert.equal(github.head, before);

  // Even when it arrives at the last moment.
  const late = await open(github);
  github.beforeUpdate = () => github.edit({ "b.c": "later" });
  await assert.rejects(late.commit(write(late.w, "a.c", "mine")));
  assert.deepEqual(github.list(), {
    "a.c": "1",
    "b.c": "later",
    "new.c": "theirs",
  });
});

test("a commit that Clover did not hear about does not block the next one", async () => {
  const github = await project({ "a.c": "1", "b.c": "1" });
  const { w, session, commit, changes } = await open(github);
  const edited = write(w, "a.c", "2");
  await commitChanges(session, edited, w.repository, "Two");
  const after = github.head;
  // The page closed before it could save that. Nothing is left to send.
  const recovered = await commit(edited);
  assert.equal(github.head, after);
  assert.deepEqual(await changes(recovered), []);
  await commit(write(edited, "b.c", "2"));
  assert.deepEqual(github.list(), { "a.c": "2", "b.c": "2" });
});

test("a notebook with outputs is not a change until it is edited", async () => {
  const book = newDoc("lab.ccnb");
  book.cells![0] = {
    ...book.cells![0],
    source: "int a;",
    output: { text: "saved result", series: [] },
  };
  const github = await project({ "lab.ccnb": serialize(book), "a.c": "1" });
  const { w, changes, commit } = await open(github);
  assert.deepEqual(await changes(), []);
  const other = await commit(write(w, "a.c", "2"));
  assert.match(github.list()["lab.ccnb"], /saved result/);
  assert.deepEqual(await changes(other), []);
  const edited = patchDoc(other, find(other, "lab.ccnb").id, (doc) => ({
    ...doc,
    cells: [{ ...doc.cells![0], source: "int b;" }],
  }));
  const done = await commit(edited);
  assert.match(github.list()["lab.ccnb"], /int b;/);
  assert.deepEqual(await changes(done), []);
});

test("a commit refuses to replace what Clover can't open", async () => {
  const github = await project({
    "a.c": "1",
    "data/large.bin": "x".repeat(MAX_FILE + 1),
  });
  const { w, commit } = await open(github);
  const before = github.head;
  for (const name of ["data", "data/large.bin", "data/large.bin/x.c"])
    await assert.rejects(
      commit(insertFile(w, docFromBytes(name, new Uint8Array([49])))),
      /can't open/,
    );
  assert.equal(github.head, before);
});

test("a repository that became public needs a second look", async () => {
  const github = await project({ "a.c": "1" });
  github.isPrivate = true;
  const { w } = await open(github);
  github.isPrivate = false;
  const before = github.head;
  const session = (isPrivate: boolean) =>
    new Repository(
      {
        token: github.token,
        repository: github.id,
        path: github.path,
        branch: "main",
        isPrivate,
      },
      github.fetch,
      "open",
    );
  const edited = write(w, "a.c", "2");
  await assert.rejects(
    commitChanges(session(true), edited, w.repository, "Two"),
    /public now/,
  );
  assert.equal(github.head, before);
  const next = await commitChanges(session(false), edited, w.repository, "Two");
  assert.equal(next.isPrivate, false);
});

test("large and empty repositories explain why they don't open", async () => {
  const github = await project(
    Object.fromEntries(
      Array.from({ length: 1001 }, (_, i) => [`f${i}.c`, "same"]),
    ),
  );
  await assert.rejects(open(github), /up to 1000 files.*1001 files/);
  const empty = new FakeGitHub();
  await assert.rejects(open(empty), /is empty/);
  assert.equal(empty.head, undefined);
});

test("the key that fits is found, and the closest problem explained", async () => {
  const reader = new GitHubError("permission", "read only");
  const stranger = new GitHubError("missing", "not found");
  const use = (answers: Record<string, unknown>) => async (key: string) => {
    const answer = answers[key];
    if (answer instanceof Error) throw answer;
    return answer;
  };
  assert.equal(
    await withKeys(["a", "b", "c"], use({ a: stranger, b: reader, c: "ok" })),
    "ok",
  );
  await assert.rejects(
    withKeys(["b", "a"], use({ a: stranger, b: reader })),
    reader,
  );
  const offline = new GitHubError("offline", "no connection");
  await assert.rejects(
    withKeys(["a", "b"], use({ a: offline, b: "ok" })),
    offline,
  );
  await assert.rejects(withKeys([], use({})), /Add a GitHub key/);
});

test("an expired key does not hide the repositories of another", async () => {
  const github = await project({ "a.c": "1" });
  const found = await listAll(["expired", github.token], github.fetch);
  assert.deepEqual(
    found.map(({ path }) => path),
    ["ada/engine"],
  );
  await assert.rejects(listAll(["expired"], github.fetch), /does not accept/);
});

test("a public repository opens without a key", async () => {
  const github = await project({
    "src/two words #1.c": "int a;\n",
    "logo.png": Uint8Array.from([0, 255]),
    "README.md": "# Engine\n",
  });
  const { w, changes, commit } = await open(github, [], noKey);
  assert.equal(find(w, "src/two words #1.c").source, "int a;\n");
  assert.deepEqual(await changes(), []);
  // The API answers only 60 requests an hour, so files must not count.
  const files = github.requests.filter((r) => r.startsWith("GET https://raw"));
  assert.equal(files.length, 3);
  assert.ok(github.requests.length - files.length <= 5);
  await assert.rejects(commit(write(w, "src/two words #1.c", "int b;\n")));

  github.isPrivate = true;
  await assert.rejects(open(github, [], noKey), /no public repository/);
});

test("links to a repository are understood", () => {
  for (const text of [
    "ada/engine",
    " ada/engine/ ",
    "github.com/ada/engine",
    "https://github.com/ada/engine",
    "https://www.github.com/ada/engine.git",
    "http://github.com/ada/engine/issues/3?q=a#b",
    "https://github.com/ada/engine#readme",
    "git@github.com:ada/engine.git",
    "ssh://git@github.com/ada/engine.git",
  ])
    assert.deepEqual(readLink(text), { path: "ada/engine", hasBranch: false });
  assert.deepEqual(readLink("https://github.com/ada/a.b/tree/dev/src"), {
    path: "ada/a.b",
    hasBranch: true,
  });
  for (const text of [
    "",
    "engine",
    "src/lib/a.c",
    "https://github.com/ada",
    "https://gitlab.com/ada/engine",
    "ada/..",
  ])
    assert.equal(readLink(text), undefined, text);
});

test("a commit message has a title and an optional description", () => {
  const message = (title: string, description: string) =>
    commitMessage({ title, description });
  assert.equal(message(" Fix the parser ", ""), "Fix the parser");
  assert.equal(
    message("Fix the parser", "It lost\nthe last line.\n"),
    "Fix the parser\n\nIt lost\nthe last line.",
  );
});
