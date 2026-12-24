import { blobSha, hashKind } from "./blob.ts";
import { t } from "../i18n/translate.ts";

// The few GitHub REST calls that Clover needs. api.github.com accepts requests from
// any website, so the browser talks to it directly and nothing sits in between.

export type Connection = {
  // A fine-grained personal access token that the user made for one repository,
  // `signedInKey` or `noKey`.
  token: string;
  repository: number;
  // "owner/name"
  path: string;
  branch: string;
  // Set when the user expects it to be private: a save fails once it is not.
  isPrivate?: boolean;
};
export type TreeEntry = {
  path: string;
  mode: string;
  type: string;
  sha: string;
  size?: number;
};
// No content means delete. A renamed file says where it came from, so that a
// script stays executable.
export type FileChange = { path: string; content?: Uint8Array; from?: string };
export type Head = { commit: string; tree: string; entries: TreeEntry[] };

export type Failure =
  | "key" // expired, revoked or mistyped
  | "permission"
  | "missing"
  | "branch" // the repository is there, but not this branch
  | "public"
  | "limit"
  | "offline"
  | "moved" // someone else saved first
  | "other";
export class GitHubError extends Error {
  failure: Failure;
  constructor(failure: Failure, message: string) {
    super(message);
    this.failure = failure;
  }
}

// Stands for the token of a signed-in user, which changes every few hours. The
// session in signIn.ts puts the current one in its place, so it is never copied.
export const signedInKey = "signed-in";

// Reads public repositories, without an account.
export const noKey = "";

// Serves the files of public repositories. Without an account the API answers only
// 60 requests an hour, which one repository would use up.
const publicFiles = "https://raw.githubusercontent.com";
const api = "https://api.github.com";
const parallelDownloads = 6;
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
        ...(token === noKey ? {} : { Authorization: "Bearer " + token }),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted || error instanceof GitHubError) throw error;
    throw new GitHubError("offline", t("GitHub can't be reached."));
  }
  if (response.ok) return response;
  const detail: string = await response.json().then(
    ({ message, errors }) =>
      [message, ...(errors ?? []).map((e: { message?: string }) => e.message)]
        .filter(Boolean)
        .join(": "),
    () => "",
  );
  throw explain(response, detail, token);
}

function explain(response: Response, detail: string, token: string) {
  const signedIn = token === signedInKey;
  const { status, headers } = response;
  if (status === 401)
    return new GitHubError(
      "key",
      signedIn
        ? t(
            "GitHub does not accept your sign-in. Sign out, then sign in again.",
          )
        : t(
            "GitHub does not accept this key. It may have expired. Create a new one.",
          ),
    );
  if (
    status === 429 ||
    (status === 403 &&
      (headers.get("x-ratelimit-remaining") === "0" ||
        /rate limit/i.test(detail)))
  )
    return new GitHubError(
      "limit",
      token === noKey
        ? t(
            "GitHub answers only a few requests an hour without an account. Connect yours, or try again later.",
          )
        : t("GitHub asked Clover to slow down for a few minutes."),
    );
  if (status === 403)
    return new GitHubError(
      "permission",
      signedIn
        ? t(
            "Clover can't save to this repository. Add it to the repositories Clover can use on GitHub, and check that you can change it yourself.",
          )
        : t(
            "This key can't save to the repository. Give it read and write access to Contents.",
          ),
    );
  if (status === 404)
    return new GitHubError(
      "missing",
      token === noKey
        ? t(
            "GitHub has no public repository with this name. To open a private one, connect your account first.",
          )
        : signedIn
          ? t(
              "GitHub can't find this repository, or Clover may not use it yet.",
            )
          : t(
              "GitHub can't find this repository, or the key has no access to it.",
            ),
    );
  return new GitHubError(
    "other",
    t("GitHub answered with an error ({status}).", {
      status: detail ? `${status}: ${detail}` : status,
    }),
  );
}

const encodePath = (path: string) =>
  path.split("/").map(encodeURIComponent).join("/");

// `name` is a repository in the user's own account, or "owner/name".
export async function connect(
  token: string,
  name = "",
  fetcher: Fetch = fetch,
): Promise<Connection> {
  let path = name.trim() || defaultRepository;
  if (!path.includes("/")) {
    const user = await (await send(fetcher, token, "/user")).json();
    path = user.login + "/" + path;
  }
  const found = await findRepository(token, path, fetcher);
  checkPrivate(found);
  const { repository, branch } = found;
  return { token, repository, path: found.path, branch };
}

export type Account = { login: string; name?: string; picture?: string };

// Whose key or sign-in this is.
export async function findAccount(
  token: string,
  fetcher: Fetch = fetch,
  signal?: AbortSignal,
): Promise<Account> {
  const user = await (await send(fetcher, token, "/user", { signal })).json();
  return {
    login: user.login,
    name: user.name || undefined,
    picture: user.avatar_url || undefined,
  };
}

export type RepositoryInfo = {
  repository: number;
  // "owner/name"
  path: string;
  // The default branch.
  branch: string;
  isPrivate: boolean;
  // GitHub's number for the account or organization.
  owner?: number;
};
const readInfo = (found: {
  id: number;
  full_name: string;
  default_branch: string;
  private: boolean;
  owner?: { id: number };
}): RepositoryInfo => ({
  repository: found.id,
  path: found.full_name,
  branch: found.default_branch,
  isPrivate: found.private,
  owner: found.owner?.id,
});

export async function findRepository(
  token: string,
  path: string,
  fetcher: Fetch = fetch,
  signal?: AbortSignal,
) {
  const answer = await send(fetcher, token, "/repos/" + encodePath(path), {
    signal,
  });
  return readInfo(await answer.json());
}

export type NewRepository = {
  name: string;
  description: string;
  isPrivate: boolean;
  // An organization. Without one, it goes to the user's own account.
  organization?: string;
  readme: boolean;
  // Names of GitHub's templates.
  gitignore?: string;
  license?: string;
  // How Git identifies commits and files. It can't change later.
  hash: "sha1" | "sha256";
};

// GitHub Desktop starts every repository with this file too.
const firstFile = {
  name: ".gitattributes",
  text: "# Detect text files and normalize their line endings\n* text=auto\n",
};

export async function createRepository(
  token: string,
  wanted: NewRepository,
  fetcher: Fetch = fetch,
) {
  const { name, organization } = wanted;
  const path = organization
    ? `/orgs/${encodeURIComponent(organization)}/repos`
    : "/user/repos";
  try {
    const answer = await send(fetcher, token, path, {
      method: "POST",
      body: {
        name,
        description: wanted.description,
        private: wanted.isPrivate,
        auto_init: wanted.readme,
        gitignore_template: wanted.gitignore,
        license_template: wanted.license,
        hash_algorithm: wanted.hash,
      },
    });
    const info = readInfo(await answer.json());
    if (!wanted.readme) await addFirstCommit(token, info, fetcher);
    return info;
  } catch (error) {
    if (!(error instanceof GitHubError)) throw error;
    if (/already exists/i.test(error.message))
      throw new GitHubError(
        "other",
        t("There is already a repository named {name}. Choose another name.", {
          name,
        }),
      );
    // GitHub answers "not found" for an organization that refuses.
    if (error.failure === "permission" || error.failure === "missing")
      throw new GitHubError(
        "permission",
        token === signedInKey
          ? organization
            ? t("Clover may not create repositories in {organization} yet.", {
                organization,
              })
            : t("Clover may not create repositories for you yet.")
          : t("This key can't create repositories."),
      );
    throw error;
  }
}

// Clover can't open a repository without a commit, and GitHub makes one only for
// the files the user chose.
async function addFirstCommit(
  token: string,
  { path, branch }: RepositoryInfo,
  fetcher: Fetch,
) {
  try {
    const answer = await send(fetcher, token, `/repos/${path}/branches`);
    if ((await answer.json()).length) return;
    await send(fetcher, token, `/repos/${path}/contents/${firstFile.name}`, {
      method: "PUT",
      body: {
        message: "Add " + firstFile.name,
        content: btoa(firstFile.text),
        branch,
      },
    });
  } catch {
    // The repository exists, so this is no failure to create it. Opening it
    // explains what to do if it is still empty.
  }
}

export const listGitignores = async (
  token: string,
  fetcher: Fetch,
  signal?: AbortSignal,
): Promise<string[]> =>
  (await send(fetcher, token, "/gitignore/templates", { signal })).json();

export type License = { key: string; name: string };
export const listLicenses = async (
  token: string,
  fetcher: Fetch,
  signal?: AbortSignal,
): Promise<License[]> =>
  (await send(fetcher, token, "/licenses", { signal })).json();

// GitHub names a repository with letters, digits and "-", "_" and ".".
export const repositoryName = (text: string) =>
  text.trim().replace(/[^\w.-]+/g, "-");

const perPage = 100;
type Listed = Parameters<typeof readInfo>[0] & { pushed_at?: string | null };

async function listPages<T>(
  token: string,
  path: string,
  read: (answer: any) => T[],
  fetcher: Fetch,
  signal?: AbortSignal,
  maxPages = 5,
) {
  const result: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const query = `per_page=${perPage}&page=${page}`;
    const url = path + (path.includes("?") ? "&" : "?") + query;
    const answer = await send(fetcher, token, url, { signal });
    const found = read(await answer.json());
    result.push(...found);
    if (found.length < perPage) break;
  }
  return result;
}

// Where a signed-in user installed Clover: their account and organizations.
type Installation = {
  id: number;
  suspended_at?: string | null;
  account?: { login: string; type: string };
};
const listInstallations = async (fetcher: Fetch, signal?: AbortSignal) =>
  (
    await listPages<Installation>(
      signedInKey,
      "/user/installations",
      (answer) => answer.installations,
      fetcher,
      signal,
    )
  ).filter((installation) => !installation.suspended_at);

export const listOrganizations = async (fetcher: Fetch, signal?: AbortSignal) =>
  (await listInstallations(fetcher, signal)).flatMap(({ account }) =>
    account?.type === "Organization" ? [account.login] : [],
  );

// What the key can open, last changed first.
export async function listRepositories(
  token: string,
  fetcher: Fetch = fetch,
  signal?: AbortSignal,
) {
  const list = <T>(path: string, read: (answer: any) => T[]) =>
    listPages(token, path, read, fetcher, signal);
  if (token !== signedInKey)
    return (
      await list<Listed>("/user/repos?sort=pushed", (answer) => answer)
    ).map(readInfo);

  // The user chose repositories for each account and organization apart.
  const found: Listed[] = [];
  for (const { id } of await listInstallations(fetcher, signal))
    found.push(
      ...(await list<Listed>(
        `/user/installations/${id}/repositories`,
        (answer) => answer.repositories,
      )),
    );
  const pushed = (repository: Listed) => Date.parse(repository.pushed_at ?? "");
  return found
    .sort((a, b) => (pushed(b) || 0) - (pushed(a) || 0))
    .map(readInfo);
}

function checkPrivate({ path, isPrivate }: RepositoryInfo) {
  if (!isPrivate)
    throw new GitHubError(
      "public",
      t(
        "{path} is public, so anyone could read your code. Make it private on GitHub, then try again.",
        { path },
      ),
    );
}

// One branch of a repository. "sync" keeps every workspace of the user, so it
// only accepts a private repository, follows its default branch and sets up an
// empty one. "open" works on a project of the user: it can be public, and stays
// on the branch that was opened.
export class Repository {
  connection: Connection;
  #purpose: "sync" | "open";
  #fetch: Fetch;
  #signal?: AbortSignal;
  #head?: Head;
  // Commits that this session has already moved past. GitHub can briefly answer
  // with one of them after a save, which would look like someone undid the work.
  #past = new Set<string>();
  constructor(
    connection: Connection,
    fetcher: Fetch = (url, init) => fetch(url, init),
    purpose: "sync" | "open" = "sync",
  ) {
    this.connection = connection;
    this.#purpose = purpose;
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
    const { token, path, branch, isPrivate } = this.connection;
    const now = await findRepository(token, path, this.#fetch, this.#signal);
    if (this.#purpose === "sync") checkPrivate(now);
    else if (isPrivate && !now.isPrivate)
      throw new GitHubError(
        "public",
        t(
          "{path} is public now, so anyone can read what you commit. Nothing was committed. Commit again if that is what you want.",
          { path: now.path },
        ),
      );
    if (now.repository !== this.connection.repository)
      throw new GitHubError(
        "missing",
        t("This repository was replaced by another one. Connect again."),
      );
    this.connection = {
      token,
      repository: now.repository,
      path: now.path,
      branch: this.#purpose === "sync" ? now.branch : branch,
      isPrivate: now.isPrivate,
    };
  }

  // The latest commit with every path in it.
  async head(): Promise<Head> {
    if (!this.#head) await this.#inspect();
    let commit: string;
    try {
      commit = (await this.#json("git/ref/" + this.#ref)).object.sha;
    } catch (error) {
      if (!(await this.#isEmpty(error))) {
        if (error instanceof GitHubError && error.failure === "missing")
          throw new GitHubError(
            "branch",
            t(
              "The branch {branch} is no longer on GitHub. Your files are still here. Switch to another branch, or create a new one from them.",
              { branch: this.connection.branch },
            ),
          );
        throw error;
      }
      if (this.#purpose === "open")
        throw new GitHubError(
          "other",
          t("{path} is empty. Add a README on GitHub, then open it again.", {
            path: this.connection.path,
          }),
        );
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
        this.#purpose === "sync"
          ? t(
              "This repository has too many files to sync. Use a separate one for Clover.",
            )
          : t("This repository has too many files for Clover."),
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

  async branches() {
    return listPages<string>(
      this.connection.token,
      `/repos/${encodePath(this.connection.path)}/branches`,
      (answer) => answer.map(({ name }: { name: string }) => name),
      this.#fetch,
      this.#signal,
      20,
    );
  }
  async createBranch(name: string, commit: string) {
    try {
      await this.#json("git/refs", {
        method: "POST",
        body: { ref: "refs/heads/" + name, sha: commit },
      });
    } catch (error) {
      if (error instanceof GitHubError && /already exists/i.test(error.message))
        throw new GitHubError(
          "other",
          t("There is already a branch named {name}. Choose another name.", {
            name,
          }),
        );
      throw error;
    }
  }

  async #readPublic(path: string, commit: string) {
    const file = `${this.connection.path}/${commit}/${path}`;
    let response: Response;
    try {
      response = await this.#fetch(`${publicFiles}/${encodePath(file)}`, {
        signal: this.#signal,
      });
    } catch (error) {
      if (this.#signal?.aborted) throw error;
      throw new GitHubError("offline", t("GitHub can't be reached."));
    }
    if (!response.ok) throw explain(response, "", noKey);
    return response;
  }
  // `place` is where the file is, if it may not be in the latest commit.
  async read(sha: string, place?: { path: string; commit: string }) {
    // There, a file has an address by its path in a commit, not by its hash.
    const latest = this.#head?.entries.find((entry) => entry.sha === sha);
    const known =
      place ?? (latest && { path: latest.path, commit: this.#head!.commit });
    const response =
      this.connection.token === noKey && known
        ? await this.#readPublic(known.path, known.commit)
        : await this.#send("git/blobs/" + sha, { raw: true });
    const bytes = new Uint8Array(
      await response.arrayBuffer().catch(() => {
        throw new GitHubError(
          "offline",
          t("The connection to GitHub was lost."),
        );
      }),
    );
    if ((await blobSha(bytes, hashKind(sha))) !== sha)
      throw new GitHubError(
        "other",
        t("A file from GitHub arrived incomplete."),
      );
    return bytes;
  }
  // By hash. Fails as a whole if one file can't be read.
  async readAll(shas: Iterable<string>, onRead?: () => void) {
    const result = new Map<string, Uint8Array>();
    const queue = [...new Set(shas)];
    const work = async () => {
      for (let sha = queue.pop(); sha; sha = queue.pop()) {
        result.set(sha, await this.read(sha));
        onRead?.();
      }
    };
    try {
      await Promise.all(Array.from({ length: parallelDownloads }, work));
    } finally {
      // After a failure, the other downloads would continue for nothing.
      queue.length = 0;
    }
    return result;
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

  // Save everything as one commit on top of `head`, or nothing at all. Returns
  // the new commit.
  async commit(head: Head, changes: FileChange[], message: string) {
    await this.#inspect();
    const modes = new Map(head.entries.map(({ path, mode }) => [path, mode]));
    const modeOf = ({ path, from }: FileChange) =>
      modes.get(from ?? path) === "100755" ? "100755" : "100644";
    let tree = head.tree;
    for (const batch of batches(changes))
      tree = (
        await this.#json("git/trees", {
          method: "POST",
          body: {
            base_tree: tree,
            tree: await Promise.all(
              batch.map(async (change) => ({
                path: change.path,
                mode: modeOf(change),
                type: "blob",
                ...(change.content
                  ? await this.#upload(change.content)
                  : { sha: null }),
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
    for (const change of changes) {
      const { path, content } = change;
      if (content === undefined) entries.delete(path);
      else
        entries.set(path, {
          path,
          mode: modeOf(change),
          type: "blob",
          sha: await blobSha(content, hashKind(head.commit)),
        });
    }
    this.#remember({ commit: sha, tree, entries: [...entries.values()] });
    return sha;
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
