import { GitHubError, signedInKey, type Fetch } from "./github.ts";
import { t } from "../i18n/translate.ts";

// Signing in with GitHub, without anything specific to a browser page. The user
// approves Clover on github.com, which sends them back with a code. A small
// helper (helper/sign-in.js) exchanges it for a token that lasts some hours, and
// later exchanges the refresh token for the next one.

export type SignInSetup = { clientId: string; app: string; helper: string };
export type SignIn = {
  token: string;
  // Missing if the token does not expire.
  expires?: number;
  refresh?: string;
};
// What this browser must remember while the user is on github.com.
export type PendingSignIn = { state: string; verifier: string };

const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));

export async function prepareSignIn(setup: SignInSetup, returnTo: string) {
  const pending: PendingSignIn = { state: random(), verifier: random() };
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(pending.verifier),
  );
  const url =
    "https://github.com/login/oauth/authorize?" +
    new URLSearchParams({
      client_id: setup.clientId,
      redirect_uri: returnTo,
      state: pending.state,
      code_challenge: encode(new Uint8Array(hash)),
      code_challenge_method: "S256",
    });
  return { url, pending };
}

// Where the user chooses the repositories that Clover may use.
export const chooseRepositoriesUrl = (setup: SignInSetup) =>
  `https://github.com/apps/${setup.app}/installations/new`;

const ended = () =>
  new GitHubError("key", t("Your GitHub sign-in has ended. Sign in again."));

// The code in the address, if this browser asked for it. Anything else could be
// a link that signs the user in to someone else's account.
export function readCode(query: URLSearchParams, pending?: PendingSignIn) {
  if (query.get("error") === "access_denied")
    throw new GitHubError("key", t("You cancelled the sign-in on GitHub."));
  const code = query.get("code");
  if (!code || !pending || query.get("state") !== pending.state)
    throw new GitHubError("key", t("The sign-in did not finish. Try again."));
  return { code, verifier: pending.verifier };
}

async function askHelper(
  { helper }: SignInSetup,
  body: { code: string; verifier: string } | { refresh: string },
  fetcher: Fetch,
): Promise<SignIn> {
  let response: Response;
  let answer: {
    token?: string;
    expiresIn?: number;
    refresh?: string;
    error?: string;
  };
  try {
    response = await fetcher(helper, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new GitHubError("offline", t("Clover's sign-in can't be reached."));
  }
  try {
    answer = await response.json();
  } catch {
    answer = {};
  }
  const { token, expiresIn, refresh, error } = answer;
  if (response.ok && token)
    return {
      token,
      refresh,
      ...(expiresIn ? { expires: Date.now() + expiresIn * 1000 } : {}),
    };
  if (error === "bad_refresh_token" || error === "bad_verification_code")
    throw ended();
  if (error === "unverified_user_email")
    throw new GitHubError(
      "other",
      t("Verify your email address on GitHub, then sign in again."),
    );
  throw new GitHubError(
    "other",
    t("Clover's sign-in is not available right now. Try again later."),
  );
}

// Renew a little early, so that a token does not expire on its way to GitHub.
const margin = 5 * 60_000;

export type SignInSession = ReturnType<typeof createSession>;
export function createSession({
  setup,
  load,
  save,
  lock,
  onEnd = () => {},
  fetcher = (url, init) => fetch(url, init),
}: {
  setup: SignInSetup;
  load: () => Promise<SignIn | undefined>;
  save: (signIn?: SignIn) => Promise<void>;
  // GitHub accepts each refresh token once, so tabs must take turns.
  lock: <T>(work: () => Promise<T>) => Promise<T>;
  onEnd?: () => void;
  fetcher?: Fetch;
}) {
  // A token that GitHub accepts, and not the one it has just rejected.
  const token = (rejected?: string) =>
    lock(async () => {
      // Another tab may have renewed it or signed out.
      const signIn = await load();
      if (!signIn) {
        onEnd();
        throw ended();
      }
      const { expires = Infinity, refresh } = signIn;
      if (signIn.token !== rejected && Date.now() < expires - margin)
        return signIn.token;
      try {
        if (!refresh) throw ended();
        const next = await askHelper(setup, { refresh }, fetcher);
        await save(next);
        return next.token;
      } catch (error) {
        if (error instanceof GitHubError && error.failure === "key") {
          await save();
          onEnd();
        }
        throw error;
      }
    });
  return {
    finish: (answer: { code: string; verifier: string }) =>
      lock(async () => save(await askHelper(setup, answer, fetcher))),
    end: () => lock(() => save()),
    // For calls to GitHub. Puts the current token in place of `signedInKey`.
    fetch: (async (url, init) => {
      const headers = new Headers(init.headers);
      if (headers.get("Authorization") !== "Bearer " + signedInKey)
        return fetcher(url, init);
      const send = (current: string) => {
        headers.set("Authorization", "Bearer " + current);
        return fetcher(url, { ...init, headers });
      };
      const current = await token();
      const response = await send(current);
      return response.status === 401 ? send(await token(current)) : response;
    }) satisfies Fetch as Fetch,
  };
}
