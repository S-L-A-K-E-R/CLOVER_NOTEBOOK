import assert from "node:assert/strict";
import test from "node:test";
import { listAll } from "../src/repositories/keys.ts";
import { connect, GitHubError, signedInKey } from "../src/sync/github.ts";
import {
  createSession,
  prepareSignIn,
  readCode,
  type SignIn,
} from "../src/sync/signIn.ts";
import { FakeGitHub } from "./fakeGitHub.ts";
import { FakeSignIn } from "./fakeSignIn.ts";

// Browser tabs that share one storage and one lock.
function browser() {
  const github = new FakeGitHub();
  const signIn = new FakeSignIn(github);
  const shared = { saved: undefined as SignIn | undefined, online: true };
  let turn: Promise<unknown> = Promise.resolve();
  const tab = () => {
    const state = { ended: 0 };
    const session = createSession({
      setup: signIn.setup,
      load: async () => shared.saved,
      save: async (next) => {
        shared.saved = next;
      },
      lock: (work) => {
        const mine = turn.then(work);
        turn = mine.catch(() => {});
        return mine;
      },
      onEnd: () => state.ended++,
      fetcher: async (url, init) => {
        if (!shared.online) throw new TypeError("Failed to fetch");
        return url === signIn.setup.helper
          ? signIn.ask(init)
          : github.fetch(url, init);
      },
    });
    return { ...session, state };
  };
  async function enter(session = tab()) {
    const { url, pending } = await prepareSignIn(signIn.setup, "https://a.b/");
    const query = new URL(signIn.approve(url)).searchParams;
    await session.finish(readCode(query, pending));
    return session;
  }
  return { github, signIn, shared, tab, enter };
}
const failsWith = (failure: string) => (error: unknown) =>
  error instanceof GitHubError && error.failure === failure;

test("signing in opens the repositories the user chose", async () => {
  const { github, enter } = browser();
  const session = await enter();
  const [found] = await listAll([signedInKey], session.fetch);
  assert.equal(found.path, github.path);
  const connection = await connect(signedInKey, "", session.fetch);
  assert.equal(connection.path, github.path);
  // The real token stays in its own record.
  assert.equal(connection.token, signedInKey);
  github.installed = false;
  assert.deepEqual(await listAll([signedInKey], session.fetch), []);
  await assert.rejects(
    connect(signedInKey, "", session.fetch),
    failsWith("missing"),
  );
});

test("tabs renew an expired token once, and share the new one", async () => {
  const { github, signIn, shared, tab, enter } = browser();
  const first = await enter();
  const second = tab();
  const old = github.token;
  shared.saved!.expires = Date.now() + 1000;
  const asked = signIn.requests.length;
  await Promise.all(
    [first, second, first].map((s) => connect(signedInKey, "", s.fetch)),
  );
  assert.equal(signIn.requests.length, asked + 1);
  assert.notEqual(github.token, old);
  assert.equal(shared.saved!.token, github.token);
});

test("a token that GitHub rejects early is renewed", async () => {
  const { shared, enter } = browser();
  const session = await enter();
  // For example because the clock of this device is wrong.
  shared.saved = { ...shared.saved!, token: "ghu_old" };
  await connect(signedInKey, "", session.fetch);
  assert.notEqual(shared.saved!.token, "ghu_old");
});

test("only a refused renewal ends the sign-in", async () => {
  const { signIn, shared, enter } = browser();
  const session = await enter();
  shared.saved!.expires = 0;
  shared.online = false;
  await assert.rejects(
    connect(signedInKey, "", session.fetch),
    failsWith("offline"),
  );
  assert.ok(shared.saved);
  assert.equal(session.state.ended, 0);

  shared.online = true;
  signIn.revoked = true;
  await assert.rejects(
    connect(signedInKey, "", session.fetch),
    failsWith("key"),
  );
  assert.equal(shared.saved, undefined);
  assert.equal(session.state.ended, 1);
});

test("a code counts only in the browser that asked for it", async () => {
  const { signIn } = browser();
  const { url, pending } = await prepareSignIn(signIn.setup, "https://a.b/");
  const query = new URL(signIn.approve(url)).searchParams;
  assert.throws(() => readCode(query), failsWith("key"));
  assert.throws(
    () => readCode(query, { ...pending, state: "other" }),
    failsWith("key"),
  );
  const { code } = readCode(query, pending);
  const stolen = await signIn.ask({
    method: "POST",
    body: JSON.stringify({ code, verifier: "guess" }),
  });
  assert.equal(stolen.status, 400);
});

test("the helper answers only the site, and never shows the secret", async () => {
  const { signIn } = browser();
  const body = JSON.stringify({ refresh: "unknown" });
  const post = { method: "POST", body };
  const statuses = [
    [await signIn.ask(post, "https://elsewhere.test"), 403],
    [await signIn.ask({ method: "OPTIONS" }), 204],
    [await signIn.ask({ method: "GET" }), 405],
    [await signIn.ask({ method: "POST", body: "{" }), 400],
    [await signIn.ask({ method: "POST", body: "null" }), 400],
    [await signIn.ask({ method: "POST", body: '{"code":"a"}' }), 400],
    [await signIn.ask({ method: "POST", body: "x".repeat(5000) }), 400],
    [await signIn.ask(post, undefined, {}), 500],
    [await signIn.ask(post), 400],
  ] as const;
  for (const [answer, status] of statuses) {
    assert.equal(answer.status, status);
    assert.doesNotMatch(await answer.text(), /secret/);
  }
});
