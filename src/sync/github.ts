import { blobSha, hashKind } from "./blob.ts";

// The few GitHub REST calls that sync needs. api.github.com accepts requests from
// any website, so the browser talks to it directly and nothing sits in between.

export type Connection = {
  // A fine-grained personal access token that the user made for one repository.
  token: string;
  repository: number;
  // "owner/name"
  path: string;
  branch: string;
};
export type TreeEntry = {
  path: string;
  mode: string;
  type: string;
  sha: string;
  size?: number;
};
// No content means delete.
export type FileChange = { path: string; content?: Uint8Array };
export type Head = { commit: string; tree: string; entries: TreeEntry[] };

export type Failure =
  | "key" // expired, revoked or mistyped
  | "permission"
  | "missing"
  | "public"
  | "limit"
  | "offline"
  | "moved" // another device saved first
  | "other";
export class GitHubError extends Error {
  failure: Failure;
  constructor(failure: Failure, message: string) {
    super(message);
    this.failure = failure;
  }
}

const api = "https://api.github.com";
const treeBatch = 4 * 1024 * 1024;
const defaultRepository = "clover-workspaces";

type Request = {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  raw?: boolean;
};
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

async function send(
  fetcher: Fetch,
  token: string,
  path: string,
  { method = "GET", body, signal, raw }: Request = {},
) {
  let response: Response;
  try {
    response = await fetcher(api + path, {
      method,
      signal,
      // GitHub lets browsers reuse answers for a minute. That would hide work
      // another device has just saved.
      cache: "no-store",
      headers: {
        Accept: raw
          ? "application/vnd.github.raw+json"
          : "application/vnd.github+json",
        Authorization: "Bearer " + token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new GitHubError("offline", "GitHub can't be reached.");
  }
  if (response.ok) return response;
  const detail: string = await response.json().then(
    (answer) => String(answer?.message ?? ""),
    () => "",
  );
  throw explain(response, detail);
}

function explain(response: Response, detail: string) {
  const { status, headers } = response;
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
      "GitHub asked Clover to slow down. Sync will try again in a few minutes.",
    );
  if (status === 403)
    return new GitHubError(
      "permission",
      "This key can't save to the repository. Give it read and write access to Contents.",
    );
  if (status === 404)
    return new GitHubError(
      "missing",
      "GitHub can't find this repository, or the key has no access to it.",
    );
  return new GitHubError(
    "other",
    `GitHub answered with an error (${status}${detail ? ": " + detail : ""}).`,
  );
}

const encodePath = (path: string) =>
  path.split("/").map(encodeURIComponent).join("/");

// `repository` is a name in the user's own account, or "owner/name".
export async function connect(
  token: string,
  repository = "",
  fetcher: Fetch = fetch,
): Promise<Connection> {
  let path = repository.trim() || defaultRepository;
  if (!path.includes("/")) {
    const user = await (await send(fetcher, token, "/user")).json();
    path = user.login + "/" + path;
  }
  return inspect({ token, path }, fetcher);
}

async function inspect(
  { token, path }: { token: string; path: string },
  fetcher: Fetch,
  signal?: AbortSignal,
): Promise<Connection> {
  const found = await (
    await send(fetcher, token, "/repos/" + encodePath(path), { signal })
  ).json();
  if (!found.private)
    throw new GitHubError(
      "public",
      `${found.full_name} is public, so anyone could read your code. Make it private on GitHub, then try again.`,
    );
  return {
    token,
    repository: found.id,
    path: found.full_name,
    branch: found.default_branch,
  };
}

export class Repository {
  connection: Connection;
  #fetch: Fetch;
  #signal?: AbortSignal;
  #head?: Head;
  // Commits that this session has already moved past. GitHub can briefly answer
  // with one of them after a save, which would look like someone undid the work.
  #past = new Set<string>();
  constructor(
    connection: Connection,
    fetcher: Fetch = (url, init) => fetch(url, init),
  ) {
    this.connection = connection;
    this.#fetch = fetcher;
  }
  withSignal(signal: AbortSignal) {
    this.#signal = signal;
    return this;
  }
  async #send(path: string, request: Request = {}) {
    return send(
      this.#fetch,
      this.connection.token,
      `/repos/${encodePath(this.connection.path)}/${path}`,
      { ...request, signal: this.#signal },
    );
  }
  async #json(path: string, request?: Request) {
    return (await this.#send(path, request)).json();
  }
  get #ref() {
    return "heads/" + encodePath(this.connection.branch);
  }

  // The owner can publish or replace the repository at any time.
  async #inspect() {
    const now = await inspect(this.connection, this.#fetch, this.#signal);
    if (now.repository !== this.connection.repository)
      throw new GitHubError(
        "missing",
        "This repository was replaced by another one. Connect again.",
      );
    this.connection = now;
  }

  // The latest commit with every path in it.
  async head(): Promise<Head> {
    if (!this.#head) await this.#inspect();
    let commit: string;
    try {
      commit = (await this.#json("git/ref/" + this.#ref)).object.sha;
    } catch (error) {
      if (!(await this.#isEmpty(error))) throw error;
      commit = await this.#initialize();
    }
    if (this.#head && (commit === this.#head.commit || this.#past.has(commit)))
      return this.#head;
    const tree = (await this.#json("git/commits/" + commit)).tree.sha;
    const listing = await this.#json(`git/trees/${tree}?recursive=1`);
    // A partial list would make the missing files look deleted.
    if (listing.truncated)
      throw new GitHubError(
        "other",
        "This repository has too many files to sync. Use a separate one for Clover.",
      );
    this.#remember({ commit, tree, entries: listing.tree });
    return this.#head!;
  }
  #remember(head: Head) {
    if (this.#head) this.#past.add(this.#head.commit);
    this.#past.delete(head.commit);
    this.#head = head;
  }
  // A new repository has no commit, and GitHub's Git calls refuse to work on it.
  async #isEmpty(error: unknown) {
    if (!(error instanceof GitHubError)) return false;
    if (/empty/i.test(error.message)) return true;
    if (error.failure !== "missing") return false;
    const branches = await this.#json("branches?per_page=1");
    return branches.length === 0;
  }
  async #initialize(): Promise<string> {
    const text =
      "# Clover workspaces\n\nClover keeps your code here. Each folder is one workspace.\n";
    const created = await this.#json("contents/README.md", {
      method: "PUT",
      body: { message: "Set up Clover sync", content: btoa(text) },
    });
    return created.commit.sha;
  }

  async read(sha: string) {
    const response = await this.#send("git/blobs/" + sha, { raw: true });
    const bytes = new Uint8Array(
      await response.arrayBuffer().catch(() => {
        throw new GitHubError("offline", "The connection to GitHub was lost.");
      }),
    );
    if ((await blobSha(bytes, hashKind(sha))) !== sha)
      throw new GitHubError("other", "A file from GitHub arrived incomplete.");
    return bytes;
  }

  // Text can travel inside the tree, which saves a request per file.
  async #upload(bytes: Uint8Array) {
    try {
      const decoder = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      });
      const content = decoder.decode(bytes);
      if (!content.includes("\0")) return { content };
    } catch {
      // Not UTF-8 text.
    }
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const { sha } = await this.#json("git/blobs", {
      method: "POST",
      body: { content: btoa(binary), encoding: "base64" },
    });
    return { sha };
  }

  // Save everything as one commit on top of `head`, or nothing at all.
  async commit(head: Head, changes: FileChange[], message: string) {
    await this.#inspect();
    let tree = head.tree;
    for (const batch of batches(changes))
      tree = (
        await this.#json("git/trees", {
          method: "POST",
          body: {
            base_tree: tree,
            tree: await Promise.all(
              batch.map(async ({ path, content }) => ({
                path,
                mode: "100644",
                type: "blob",
                ...(content ? await this.#upload(content) : { sha: null }),
              })),
            ),
          },
        })
      ).sha;
    const { sha } = await this.#json("git/commits", {
      method: "POST",
      body: { message, tree, parents: [head.commit] },
    });
    try {
      await this.#json("git/refs/" + this.#ref, {
        method: "PATCH",
        // Never force: if another device saved meanwhile, merge with it first.
        body: { sha, force: false },
      });
    } catch (error) {
      if (error instanceof GitHubError && error.failure === "other")
        throw new GitHubError("moved", error.message);
      throw error;
    }
    const entries = new Map(head.entries.map((entry) => [entry.path, entry]));
    for (const { path, content } of changes)
      if (content === undefined) entries.delete(path);
      else
        entries.set(path, {
          path,
          mode: "100644",
          type: "blob",
          sha: await blobSha(content, hashKind(head.commit)),
        });
    this.#remember({ commit: sha, tree, entries: [...entries.values()] });
  }
}

// Deletions go first and on their own. A file can take the name of a folder that
// is removed in the same commit, or the other way round, and GitHub does not say
// in which order it applies one list.
function batches(changes: FileChange[]) {
  const deleted = changes.filter((change) => !change.content);
  const written = changes.filter((change) => change.content);
  return [...(deleted.length ? [deleted] : []), ...bySize(written)];
}

function bySize(changes: FileChange[]) {
  const result: FileChange[][] = [];
  let size = Infinity;
  for (const change of changes) {
    const next = change.content?.length ?? 0;
    if (size + next > treeBatch) {
      result.push([]);
      size = 0;
    }
    result.at(-1)!.push(change);
    size += next;
  }
  return result;
}
