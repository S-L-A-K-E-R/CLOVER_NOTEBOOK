import { parents } from "../src/paths.ts";
import { blobSha, type HashKind } from "../src/sync/blob.ts";

// The part of GitHub's REST API that Clover uses, for one repository. It is
// as strict as the real one where that matters: Git calls fail while the
// repository is empty, and a branch only moves forward.
export class FakeGitHub {
  token = "github_pat_test";
  id = 7;
  path = "ada/clover-workspaces";
  // GitHub's number for the owner.
  owner = 1;
  // Whether the key may save, as opposed to only read.
  canWrite = true;
  // Whether a user who signed in lets Clover use the repository.
  installed = true;
  // Files that are not ordinary ones, such as scripts: "100755".
  modes = new Map<string, string>();
  // What the user created from Clover, as sent.
  created: Record<string, unknown>[] = [];
  // Whether the user accepted Clover's permission to create repositories.
  canCreate = true;
  isPrivate = true;
  kind: HashKind = "SHA-1";
  online = true;
  requests: string[] = [];
  // Of the commits that Clover made.
  messages: string[] = [];
  // Runs before a branch moves, to let another device save first.
  beforeUpdate?: () => Promise<void>;
  // Answer with this older commit, like a GitHub server that lags behind.
  stale?: string;
  // Of the default branch, main.
  head?: string;
  // The latest commit of every other branch.
  branches = new Map<string, string>();
  commits = new Map<string, { tree: string; parents: string[] }>();
  trees = new Map<string, Map<string, string>>();
  blobs = new Map<string, Uint8Array>();
  #count = 0;

  #id = () =>
    (++this.#count).toString(16).padStart(this.kind === "SHA-1" ? 40 : 64, "0");
  async #blob(content: string | Uint8Array) {
    const bytes =
      typeof content === "string" ? new TextEncoder().encode(content) : content;
    const sha = await blobSha(bytes, this.kind);
    this.blobs.set(sha, bytes);
    return sha;
  }
  #tree(files: Map<string, string>) {
    const sha = this.#id();
    this.trees.set(sha, files);
    return sha;
  }
  #commit(tree: string, parents: string[]) {
    const sha = this.#id();
    this.commits.set(sha, { tree, parents });
    return sha;
  }
  #headOf = (branch: string) =>
    branch === "main" ? this.head : this.branches.get(branch);
  #move(branch: string, commit: string) {
    if (branch === "main") this.head = commit;
    else this.branches.set(branch, commit);
  }
  #files = (commit = this.head!) =>
    this.trees.get(this.commits.get(commit)!.tree)!;

  // Change files as if the user did it on github.com. null deletes.
  // A new branch starts at main.
  async edit(
    changes: Record<string, string | Uint8Array | null>,
    branch = "main",
  ) {
    const head = this.#headOf(branch) ?? this.head;
    const files = new Map(head ? this.#files(head) : []);
    for (const [path, content] of Object.entries(changes))
      if (content === null) files.delete(path);
      else files.set(path, await this.#blob(content));
    this.#move(branch, this.#commit(this.#tree(files), head ? [head] : []));
  }
  list(branch = "main") {
    const head = this.#headOf(branch);
    const decoder = new TextDecoder();
    return Object.fromEntries(
      [...(head ? this.#files(head) : [])]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([path, sha]) => [path, decoder.decode(this.blobs.get(sha)!)]),
    );
  }

  fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    if (!this.online) throw new TypeError("Failed to fetch");
    const method = init.method ?? "GET";
    const headers = new Headers(init.headers);
    const files = "https://raw.githubusercontent.com/";
    if (url.startsWith(files)) {
      this.requests.push("GET " + decodeURIComponent(url));
      const path = decodeURIComponent(url.slice(files.length));
      const commit = [...this.commits.keys()].find((commit) =>
        path.startsWith(`${this.path}/${commit}/`),
      );
      const sha =
        !this.isPrivate && commit
          ? this.#files(commit).get(
              path.slice(`${this.path}/${commit}/`.length),
            )
          : undefined;
      return sha
        ? new Response(Uint8Array.from(this.blobs.get(sha)!))
        : new Response("404: Not Found", { status: 404 });
    }
    const path = decodeURIComponent(
      new URL(url).href.replace("https://api.github.com", ""),
    );
    this.requests.push(method + " " + path);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const fail = (status: number, message: string) =>
      Response.json({ message }, { status });
    // Without an account, the public can read and nothing else.
    const anonymous = !headers.has("authorization");
    if (anonymous && (this.isPrivate || method !== "GET"))
      return fail(404, "Not Found");
    if (!anonymous && headers.get("authorization") !== "Bearer " + this.token)
      return fail(401, "Bad credentials");
    if (path === "/user")
      return Response.json({
        login: "ada",
        name: "Ada Lovelace",
        avatar_url: "https://avatars.githubusercontent.com/u/1?v=4",
      });
    if (path === "/gitignore/templates")
      return Response.json(["Ada", "C", "C++", "CMake", "Rust"]);
    if (path === "/licenses")
      return Response.json([
        { key: "mit", name: "MIT License" },
        { key: "unlicense", name: "The Unlicense" },
      ]);
    const root = "/repos/" + this.path;
    const info = {
      id: this.id,
      full_name: this.path,
      private: this.isPrivate,
      default_branch: "main",
      owner: { id: this.owner },
    };
    if (path.startsWith("/user/repos?")) return Response.json([info]);
    if (path.startsWith("/user/installations?"))
      return Response.json({
        installations: this.installed
          ? [
              { id: 5, account: { login: "ada", type: "User" } },
              { id: 6, account: { login: "engines", type: "Organization" } },
            ]
          : [],
      });
    if (path.startsWith("/user/installations/5/repositories?"))
      return Response.json({ repositories: [info] });
    if (path.startsWith("/user/installations/6/repositories?"))
      return Response.json({ repositories: [] });
    // The new repository takes the place of the one before.
    const owner = path.match(/^\/orgs\/([^/]+)\/repos$/)?.[1] ?? "ada";
    if (method === "POST" && /^\/(user|orgs\/[^/]+)\/repos$/.test(path)) {
      if (!this.canCreate)
        return fail(403, "Resource not accessible by integration");
      if (`${owner}/${body.name}` === this.path)
        return Response.json(
          {
            message: "Repository creation failed.",
            errors: [{ message: "name already exists on this account" }],
          },
          { status: 422 },
        );
      this.created.push(body);
      this.path = `${owner}/${body.name}`;
      this.id++;
      this.isPrivate = body.private;
      this.head = undefined;
      if (body.hash_algorithm)
        this.kind = body.hash_algorithm === "sha256" ? "SHA-256" : "SHA-1";
      const files = {
        ...(body.auto_init && { "README.md": `# ${body.name}\n` }),
        ...(body.gitignore_template && { ".gitignore": "*.o\n" }),
        ...(body.license_template && { LICENSE: "Free\n" }),
      };
      if (Object.keys(files).length) await this.edit(files);
      return Response.json(
        { ...info, id: this.id, full_name: this.path, private: body.private },
        { status: 201 },
      );
    }
    if (this.token.startsWith("ghu_") && !this.installed)
      return fail(404, "Not Found");
    if (path === root) return Response.json(info);
    if (!path.startsWith(root + "/")) return fail(404, "Not Found");
    if (method !== "GET" && !this.canWrite)
      return fail(403, "Resource not accessible by personal access token");
    const route = path.slice(root.length + 1);
    if (method === "PUT" && route.startsWith("contents/")) {
      await this.edit({ [route.slice(9)]: atob(body.content) });
      return Response.json({ commit: { sha: this.head } }, { status: 201 });
    }
    if (route.startsWith("branches"))
      return Response.json(
        this.head
          ? ["main", ...this.branches.keys()].map((name) => ({ name }))
          : [],
      );
    if (!this.head) return fail(409, "Git Repository is empty.");
    const branch = route.match(/^git\/refs?\/heads\/(.+)/)?.[1] ?? "";
    if (method === "GET" && branch) {
      const head = this.#headOf(branch);
      return head
        ? Response.json({ object: { sha: this.stale ?? head } })
        : fail(404, "Not Found");
    }
    if (method === "POST" && route === "git/refs") {
      const name = body.ref.replace("refs/heads/", "");
      if (this.#headOf(name)) return fail(422, "Reference already exists");
      if (!this.commits.has(body.sha))
        return fail(422, "Object does not exist");
      this.branches.set(name, body.sha);
      return Response.json({ ref: body.ref }, { status: 201 });
    }
    const [, kind, sha] =
      route.match(/^git\/(commits|trees|blobs)\/(\w+)/) ?? [];
    if (method === "GET" && kind === "commits")
      return Response.json({ tree: { sha: this.commits.get(sha)!.tree } });
    if (method === "GET" && kind === "trees")
      return Response.json({
        truncated: false,
        tree: [...this.trees.get(sha)!].map(([path, blob]) => ({
          path,
          mode: this.modes.get(path) ?? "100644",
          type: "blob",
          sha: blob,
          size: this.blobs.get(blob)!.length,
        })),
      });
    if (method === "GET" && kind === "blobs")
      return new Response(Uint8Array.from(this.blobs.get(sha)!));
    if (method === "POST" && route === "git/blobs") {
      const bytes = Buffer.from(body.content, body.encoding);
      return Response.json(
        { sha: await this.#blob(Uint8Array.from(bytes)) },
        { status: 201 },
      );
    }
    if (method === "POST" && route === "git/trees") {
      const files = new Map(this.trees.get(body.base_tree));
      for (const entry of body.tree)
        if (entry.sha === null) {
          if (!files.delete(entry.path))
            return fail(422, "GitRPC::BadObjectState");
        } else {
          this.modes.set(entry.path, entry.mode);
          files.set(entry.path, entry.sha ?? (await this.#blob(entry.content)));
        }
      const names = [
        ...files.keys(),
        ...body.tree.map((entry: { path: string }) => entry.path),
      ];
      // A name can't be a file and a folder. Clover must not rely on the order
      // of one list to get there either.
      const folders = new Set(names.flatMap(parents));
      if (names.some((name) => folders.has(name)))
        return fail(422, "GitRPC::BadObjectState");
      return Response.json({ sha: this.#tree(files) }, { status: 201 });
    }
    if (method === "POST" && route === "git/commits") {
      this.messages.push(body.message);
      return Response.json(
        { sha: this.#commit(body.tree, body.parents) },
        { status: 201 },
      );
    }
    if (method === "PATCH" && branch) {
      const other = this.beforeUpdate;
      this.beforeUpdate = undefined;
      await other?.();
      const head = this.#headOf(branch);
      if (!head) return fail(422, "Reference does not exist");
      if (!this.commits.get(body.sha)!.parents.includes(head))
        return fail(422, "Update is not a fast forward");
      this.#move(branch, body.sha);
      return Response.json({ object: { sha: body.sha } });
    }
    return fail(404, "Not Found");
  };
}
