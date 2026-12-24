import assert from "node:assert/strict";
import test from "node:test";
import { readCodeLink, repositoryHash } from "../src/links/link.ts";
import {
  exampleHash,
  isOfficialExample,
  isOfficialRepository,
} from "../src/links/official.ts";
import { addSnippet, takesSnippet, trust } from "../src/links/place.ts";
import { openRepository } from "../src/repositories/open.ts";
import { findRepository, noKey, Repository } from "../src/sync/github.ts";
import { newDoc, type Workspace } from "../src/model.ts";
import { emptyWorkspace, insertFile } from "../src/workspace.ts";
import { FakeGitHub } from "./fakeGitHub.ts";

const encode = (code: string) => Buffer.from(code).toString("base64url");
const ours = 372437149;

test("links to a repository are read and written the same way", () => {
  const link = {
    path: "ada/engine",
    branch: "fix/é (1)&file=x#",
    file: "src/a b+c.c",
  };
  const hash = repositoryHash(link);
  assert.match(hash, /^repo=ada\/engine&branch=fix\/[^()\s#]+&file=src\/\S+$/);
  assert.deepEqual(readCodeLink("#" + hash), { type: "repository", ...link });
  assert.deepEqual(readCodeLink("#repo=ada/engine"), {
    type: "repository",
    path: "ada/engine",
    branch: undefined,
    file: undefined,
  });
  // The address of a page on GitHub works too.
  const pasted = readCodeLink("#repo=https://github.com/ada/engine/tree/dev");
  assert.deepEqual(pasted, {
    type: "repository",
    path: "ada/engine",
    branch: "dev",
    file: undefined,
  });
});

test("links to one file keep every character", () => {
  const code = '\uFEFFint main(void) {\r\n  puts("é 🍀"); // a+b/c\r\n}\n';
  assert.deepEqual(readCodeLink(`#name=plot_bar.c&code=${encode(code)}`), {
    type: "snippet",
    name: "plot_bar.c",
    code,
  });
});

test("other addresses are left alone and damaged links are noticed", () => {
  for (const hash of ["", "#", "#usage", "#name=a.c", "#file=a.c"])
    assert.equal(readCodeLink(hash), undefined, hash);
  for (const hash of [
    "#repo=",
    "#repo=engine",
    "#repo=ada/..",
    "#repo=https://example.com/ada/engine",
    // GitHub's address of a pull request, which anyone can make.
    "#repo=ada/engine&branch=../pull/5/head",
    "#repo=ada/engine&branch=main/../../pull/5/head",
    "#repo=ada/engine&branch=./main",
    "#repo=ada/engine&branch=a//b",
    "#code=" + encode("int x;"),
    "#name=a.c&code=%%%",
    "#name=a.c&code=" + Buffer.from([0xff, 0xfe]).toString("base64url"),
  ])
    assert.equal(readCodeLink(hash), "damaged", hash);
});

test("the website and Clover agree on the hash of an example", async () => {
  // SHA-256 of the bytes "a.c", 0 and "x", also tested in website-homepage.
  assert.equal(
    await exampleHash("a.c", "x"),
    "25ae5cdc295fbd530bb15d87fb08ba926b2b88cb5fa544cfbf178a7e60d19c94",
  );
});

test("only the default branch of our own repositories is official", async () => {
  const info = {
    repository: 1,
    path: "clover-notebook/examples",
    branch: "main",
    isPrivate: false,
    owner: ours,
  };
  assert.equal(isOfficialRepository(info, "main"), true);
  for (const branch of ["dev", "Main", "main ", "refs/heads/main", ""])
    assert.equal(isOfficialRepository(info, branch), false, branch);
  // The name says nothing: it can be freed, taken over or imitated.
  assert.equal(isOfficialRepository({ ...info, owner: 1 }, "main"), false);
  assert.equal(
    isOfficialRepository({ ...info, owner: undefined }, "main"),
    false,
  );

  // The owner comes from GitHub's answer.
  const github = new FakeGitHub();
  github.path = "clover-notebook/examples";
  github.isPrivate = false;
  const ask = () => findRepository(noKey, github.path, github.fetch);
  assert.equal(isOfficialRepository(await ask(), "main"), false);
  github.owner = ours;
  assert.equal(isOfficialRepository(await ask(), "main"), true);
});

test("a branch that is not there is told apart from other problems", async () => {
  const github = new FakeGitHub();
  github.isPrivate = false;
  await github.edit({ "main.c": "int main(void) { return 0; }\n" });
  const info = await findRepository(noKey, github.path, github.fetch);
  const connection = { token: noKey, ...info, branch: "gone" };
  const repository = new Repository(connection, github.fetch, "open");
  await assert.rejects(openRepository(repository, info, []), {
    failure: "branch",
  });
});

test("an example is official only if the website lists exactly this code", async () => {
  const code = "int main(void) { return 0; }\n";
  const list = [await exampleHash("a.c", code)];
  const asked: [string, RequestInit][] = [];
  const answer = (body: unknown, status = 200) =>
    (async (url: string, init: RequestInit) => {
      asked.push([url, init]);
      return Response.json(body, { status });
    }) as typeof fetch;
  const website = answer({ version: 1, sha256: list });
  assert.equal(await isOfficialExample("a.c", code, website), true);
  // Nothing about the code leaves the browser.
  assert.equal(asked[0][0], "https://clover-notebook.net/examples.json");
  assert.equal(asked[0][1].body, undefined);
  for (const [name, text] of [
    ["b.c", code],
    ["a.c", code + " "],
    ["a.c", code.replaceAll("\n", "\r\n")],
    ["a.c", "\uFEFF" + code],
    ["a", ".c" + code],
  ])
    assert.equal(await isOfficialExample(name, text, website), false, name);
  // Any doubt means no.
  for (const broken of [
    answer({ sha256: list }, 404),
    answer({}),
    answer(null),
    answer({ sha256: list[0] }),
    (() => Promise.reject(TypeError("offline"))) as typeof fetch,
  ])
    assert.equal(await isOfficialExample("a.c", code, broken), false);
});

test("our examples share a workspace, and stay out of the user's own", () => {
  const snippet = { name: "a.c", code: "int a;\r\n", official: true };
  const own = emptyWorkspace("Examples");
  const second = { ...own, name: "Examples (2)" };
  assert.equal(takesSnippet(own, "Examples", snippet), true);
  assert.equal(takesSnippet(second, "Examples", snippet), true);
  assert.equal(takesSnippet(own, "Exam", snippet), false);
  // A workspace of a repository could commit it, and untrusted code change it.
  const repository = { id: 1 } as never;
  assert.equal(
    takesSnippet({ ...own, repository }, "Examples", snippet),
    false,
  );
  assert.equal(
    takesSnippet({ ...own, untrusted: {} }, "Examples", snippet),
    false,
  );

  const first = addSnippet(own, snippet);
  assert.equal(first.untrusted, undefined);
  assert.deepEqual(addSnippet(first, snippet).files, first.files);
  const both = addSnippet(first, { ...snippet, code: "int b;\n" });
  assert.deepEqual(
    both.files.map((f) => f.name),
    ["a.c", "a-2.c"],
  );
  assert.equal(both.active, both.files[1].id);
});

test("other people's code never joins other code", () => {
  const snippet = { name: "a.c", code: "int a;\n", official: false };
  const takes = (w: Workspace, wanted = snippet) =>
    takesSnippet(w, "Shared code", wanted);
  const empty = emptyWorkspace("Shared code");
  assert.equal(takes(empty), false);
  const shared = addSnippet(empty, snippet);
  assert.deepEqual(shared.untrusted, {});
  // The same link again leads back to it, with what the user decided.
  const trusted = trust(shared);
  assert.equal("untrusted" in trusted, false);
  assert.equal(takes(shared), true);
  assert.equal(takes(trusted), true);
  assert.deepEqual(addSnippet(shared, snippet).untrusted, {});
  for (const other of [
    { ...snippet, name: "b.c" },
    { ...snippet, code: "int b;\n" },
  ]) {
    assert.equal(takes(shared, other), false);
    assert.equal(takes(trusted, other), false);
  }
  // Someone added a file beside it.
  assert.equal(
    takes(insertFile(trusted, newDoc("plot.h", "int plot;\n"))),
    false,
  );
  for (const name of ["../a.c", "/a.c", "a\0.c", "x".repeat(500)])
    assert.throws(() => addSnippet(empty, { ...snippet, name }), name);
  assert.throws(() =>
    addSnippet(empty, { ...snippet, name: "a.ccnb", code: "{" }),
  );
});
