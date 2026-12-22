// Calls to GitHub's REST API. It accepts requests from any website, so the
// browser talks to it directly and nothing sits in between.

export type Connection = {
  // A personal access token that the user created for Clover.
  token: string;
  login: string;
};
export type Failure =
  | "key" // expired, revoked or mistyped
  | "permission"
  | "missing"
  | "limit"
  | "offline"
  | "moved" // another device saved at the same moment
  | "other";
export class GitHubError extends Error {
  failure: Failure;
  constructor(failure: Failure, message: string) {
    super(message);
    this.failure = failure;
  }
}
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
type Request = { method?: string; body?: unknown };

const api = "https://api.github.com";

export class GitHub {
  #token: string;
  #fetch: Fetch;
  #signal?: AbortSignal;
  constructor(
    token: string,
    signal?: AbortSignal,
    fetcher: Fetch = (url, init) => fetch(url, init),
  ) {
    this.#token = token;
    this.#signal = signal;
    this.#fetch = fetcher;
  }

  async json(path: string, { method = "GET", body }: Request = {}) {
    const response = await this.#request(api + path, {
      method,
      // Always ask GitHub, but let it answer "not changed" without sending
      // everything again. By default browsers reuse an answer for a minute.
      cache: "no-cache",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Bearer " + this.#token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.ok) return this.#body(response.json());
    const detail = await response.json().then(
      (answer) => String(answer?.message ?? ""),
      () => "",
    );
    throw explain(response, detail);
  }

  // Files over 1 MB come from another address. It must not receive the key.
  async raw(url: string) {
    if (new URL(url).origin !== "https://gist.githubusercontent.com")
      throw new GitHubError("other", "GitHub gave an unexpected file address.");
    const response = await this.#request(url, {});
    if (!response.ok) throw explain(response, "");
    return this.#body(response.text());
  }

  async #request(url: string, init: RequestInit) {
    return this.#body(this.#fetch(url, { ...init, signal: this.#signal }));
  }
  async #body<T>(answer: Promise<T>) {
    try {
      return await answer;
    } catch (error) {
      if (this.#signal?.aborted) throw error;
      throw new GitHubError("offline", "GitHub can't be reached.");
    }
  }
}

function explain({ status, headers }: Response, detail: string) {
  if (status === 401)
    return new GitHubError(
      "key",
      "GitHub does not accept this key. It may have expired. Create a new one.",
    );
  if (
    status === 429 ||
    (status === 403 &&
      (headers.get("x-ratelimit-remaining") === "0" ||
        /rate limit/i.test(detail)))
  )
    return new GitHubError(
      "limit",
      "GitHub asked Clover to slow down. Sync tries again in a few minutes.",
    );
  if (status === 403)
    return new GitHubError(
      "permission",
      "This key can't save Gists. Create one with write access to Gists.",
    );
  if (status === 404)
    return new GitHubError("missing", "GitHub can't find this Gist.");
  return new GitHubError(
    "other",
    `GitHub answered with an error (${status}${detail ? ": " + detail : ""}).`,
  );
}

export async function connect(
  token: string,
  fetcher?: Fetch,
): Promise<Connection> {
  const user = await new GitHub(token, undefined, fetcher).json("/user");
  return { token, login: user.login };
}
