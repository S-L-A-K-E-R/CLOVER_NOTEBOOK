import assert from "node:assert/strict";
import test from "node:test";
import type { OpenedRepository, Workspace } from "../src/model.ts";
import {
  branchName,
  createBranch,
  switchBranch,
} from "../src/repositories/branches.ts";
import {
  commitChanges,
  listChanges,
  recordCommit,
} from "../src/repositories/commit.ts";
import { openRepository } from "../src/repositories/open.ts";
import { findRepository, GitHubError, Repository } from "../src/sync/github.ts";
import { deleteFiles, patchDoc } from "../src/workspace.ts";
import { FakeGitHub } from "./fakeGitHub.ts";

type Opened = Workspace & { repository: OpenedRepository };

// main has a.c, b.c and c.c. The branch "feature" changed a.c, removed b.c and
// added new.c.
async function start() {
  const github = new FakeGitHub();
  github.isPrivate = false;
  await github.edit({ "a.c": "1\n2\n3\n4\n5\n", "b.c": "b\n", "c.c": "c\n" });
  await github.edit(
    { "a.c": "1\n2\n3\n4\nfive\n", "b.c": null, "new.c": "new\n" },
    "feature",
  );
  const { token } = github;
  const info = await findRepository(token, github.path, github.fetch);
  const session = (branch: string) =>
    new Repository({ token, ...info, branch }, github.fetch, "open");
  let w = (await openRepository(session("main"), info, [])) as Opened;
  return {
    github,
    session,
    info,
    get w() {
      return w;
    },
    write(name: string, source: string) {
      const { id } = w.files.find((f) => f.name === name)!;
      w = patchDoc(w, id, (doc) => ({ ...doc, source })) as Opened;
    },
    remove(name: string) {
      w = deleteFiles(
        w,
        w.files.filter((f) => f.name === name),
      ) as Opened;
    },
    async switchTo(branch: string) {
      const pull = await switchBranch(session(branch), () => w, w.repository);
      w = pull.apply(w) as Opened;
      return pull.report;
    },
    async create(name: string) {
      w = (await createBranch(session("main"), w.repository, name))(
        w,
      ) as Opened;
    },
    async commit() {
      const { branch } = w.repository;
      w = recordCommit(
        w,
        await commitChanges(session(branch), w, w.repository, "Update"),
      ) as Opened;
    },
    changes: async () =>
      (await listChanges(w, w.repository)).map(
        ({ kind, path }) => `${kind} ${path}`,
      ),
    text: () =>
      Object.fromEntries(w.files.map((doc) => [doc.name, doc.source]).sort()),
  };
}

test("switching there and back leaves exactly the files of each branch", async () => {
  const project = await start();
  await project.switchTo("feature");
  assert.equal(project.w.repository.branch, "feature");
  assert.deepEqual(project.text(), project.github.list("feature"));
  assert.deepEqual(await project.changes(), []);
  await project.switchTo("main");
  assert.equal(project.w.repository.branch, "main");
  assert.deepEqual(project.text(), project.github.list());
  assert.deepEqual(await project.changes(), []);
});

test("uncommitted changes come along and stay uncommitted", async () => {
  const project = await start();
  project.write("a.c", "one\n2\n3\n4\n5\n");
  project.write("b.c", "mine\n");
  project.remove("c.c");
  const report = await project.switchTo("feature");
  assert.deepEqual(project.text(), {
    "a.c": "one\n2\n3\n4\nfive\n",
    "b.c": "mine\n",
    "new.c": "new\n",
  });
  assert.deepEqual(await project.changes(), [
    "changed a.c",
    "added b.c",
    "deleted c.c",
  ]);
  assert.deepEqual(report.deletedThere, ["b.c"]);
  await project.commit();
  assert.equal(project.github.list("feature")["b.c"], "mine\n");
  assert.equal(project.github.list()["b.c"], "b\n");
});

test("a new branch keeps the work and leaves the old branch alone", async () => {
  const project = await start();
  const before = project.github.list();
  project.write("a.c", "edited\n");
  // Newer commits on main are not part of it.
  await project.github.edit({ "later.c": "later\n" });
  await project.create("fix/parser");
  assert.equal(project.w.repository.branch, "fix/parser");
  assert.deepEqual(project.github.list("fix/parser"), before);
  assert.deepEqual(await project.changes(), ["changed a.c"]);
  await project.commit();
  assert.deepEqual(await project.changes(), []);
  assert.equal(project.github.list("fix/parser")["a.c"], "edited\n");
  assert.equal(project.github.list()["a.c"], before["a.c"]);

  await assert.rejects(project.create("feature"), /already a branch named/);
  assert.equal(project.w.repository.branch, "fix/parser");
});

test("work on a branch that was deleted on GitHub can be saved to a new one", async () => {
  const project = await start();
  await project.switchTo("feature");
  project.write("new.c", "mine\n");
  project.github.branches.delete("feature");
  await assert.rejects(
    project.commit(),
    (error: GitHubError) =>
      error.failure === "branch" && /feature is no longer/.test(error.message),
  );
  await project.create("feature-2");
  await project.commit();
  assert.equal(project.github.list("feature-2")["new.c"], "mine\n");
});

test("a branch opened beside another only downloads what differs", async () => {
  const { github, session, info, w } = await start();
  const known = new Map<string, Uint8Array>();
  for (const doc of w.files)
    known.set(
      w.repository.files[doc.name],
      new TextEncoder().encode(doc.source),
    );
  github.requests.length = 0;
  const opened = await openRepository(
    session("feature"),
    info,
    [],
    undefined,
    known,
  );
  assert.equal(opened.repository!.branch, "feature");
  assert.equal(
    github.requests.filter((request) => /blobs/.test(request)).length,
    2,
  );
  assert.deepEqual(
    Object.fromEntries(opened.files.map((doc) => [doc.name, doc.source])),
    github.list("feature"),
  );
});

test("all branches are listed", async () => {
  const { session } = await start();
  assert.deepEqual(await session("main").branches(), ["main", "feature"]);
});

test("what the user types becomes a name that Git accepts", () => {
  for (const [typed, name] of [
    ["feature", "feature"],
    ["  Fix the parser ", "Fix-the-parser"],
    ["fix/two  spaces", "fix/two-spaces"],
    ["/a//b/", "a/b"],
    ["what?~^:[x]", "what-x-"],
    ["a..b", "a.b"],
    [".hidden/x.lock", "hidden/x"],
    ["-option", "option"],
    ["x@{1}", "x-1}"],
    ["été", "été"],
    ["HEAD", ""],
    ["@", ""],
    [" / ", ""],
  ])
    assert.equal(branchName(typed), name, typed);
});
