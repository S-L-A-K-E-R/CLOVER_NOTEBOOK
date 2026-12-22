import { randomUUID } from "node:crypto";

type Files = Record<string, string>;
type FakeGist = {
  id: string;
  owner: string;
  description: string;
  public: boolean;
  updated: string;
  // Newest first, like GitHub's history.
  versions: { version: string; files: Files }[];
};
type Change = { content?: string } | null;

// The part of GitHub's REST API that sync uses, for one account. It is as strict
// as the real one where that matters: Gists are flat, refuse blank files, and
// overwrite without asking.
export class FakeGitHub {
  token = "github_pat_test";
  login = "ada";
  online = true;
  canWrite = true;
  gists = new Map<string, FakeGist>();
  requests: string[] = [];
  // Runs before a Gist is saved, to let another device save first.
  beforeSave?: () => Promise<void>;
  // Give several saves the same time, as within one second.
  #clock = 0;
  frozen = false;

  #save(gist: FakeGist, files: Files) {
    if (!this.frozen) this.#clock++;
    gist.updated = new Date(this.#clock * 1000).toISOString();
    gist.versions.unshift({ version: randomUUID(), files });
  }
  // Change files as if the user did it on gist.github.com. null deletes.
  edit(name: string, changes: Record<string, string | null>) {
    const gist = this.find(name);
    const files = { ...gist.versions[0].files };
    for (const [path, content] of Object.entries(changes))
      if (content === null) delete files[path];
      else files[path] = content;
    this.#save(gist, files);
  }
  find(name: string) {
    const gist = [...this.gists.values()].find(
      (g) => g.description === "Clover workspace: " + name,
    );
    if (!gist) throw Error("No Gist for " + name);
    return gist;
  }
  files = (name: string) => this.find(name).versions[0].files;
  names = () =>
    [...this.gists.values()].map((g) => g.description.split(": ")[1]).sort();

  #answer(gist: FakeGist, { files } = gist.versions[0], status = 200) {
    return Response.json(
      {
        id: gist.id,
        owner: { login: gist.owner },
        updated_at: gist.updated,
        truncated: false,
        files: Object.fromEntries(
          Object.entries(files).map(([name, content]) => [
            name,
            {
              size: content.length,
              raw_url: `https://gist.githubusercontent.com/${gist.id}/${encodeURIComponent(name)}`,
              truncated: content.length > 1_000_000,
              content: content.slice(0, 1_000_000),
            },
          ]),
        ),
        history: gist.versions.map(({ version }) => ({ version })),
      },
      { status },
    );
  }

  fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    if (!this.online) throw new TypeError("Failed to fetch");
    const method = init.method ?? "GET";
    const { origin, pathname, searchParams } = new URL(url);
    this.requests.push(method + " " + pathname);
    const headers = new Headers(init.headers);
    const fail = (status: number, message: string) =>
      Response.json({ message }, { status });
    if (origin === "https://gist.githubusercontent.com") {
      if (headers.has("authorization"))
        throw Error("The key left GitHub's API");
      const [, id, name] = pathname.split("/");
      return new Response(
        this.gists.get(id)!.versions[0].files[decodeURIComponent(name)],
      );
    }
    if (headers.get("authorization") !== "Bearer " + this.token)
      return fail(401, "Bad credentials");
    if (pathname === "/user") return Response.json({ login: this.login });
    const [, root, id, version] = pathname.split("/");
    if (root !== "gists") return fail(404, "Not Found");
    if (method === "GET" && !id) {
      const page = Number(searchParams.get("page"));
      const listed = [...this.gists.values()]
        .filter((g) => g.owner === this.login)
        .slice((page - 1) * 100, page * 100);
      return Response.json(
        listed.map((gist) => ({
          id: gist.id,
          updated_at: gist.updated,
          files: Object.fromEntries(
            Object.keys(gist.versions[0].files).map((name) => [name, {}]),
          ),
        })),
      );
    }
    const gist = this.gists.get(id);
    if (id && !gist) return fail(404, "Not Found");
    if (method === "GET")
      return this.#answer(
        gist!,
        version ? gist!.versions.find((v) => v.version === version) : undefined,
      );
    if (!this.canWrite)
      return fail(403, "Resource not accessible by personal access token");

    const body = JSON.parse(String(init.body));
    const other = this.beforeSave;
    this.beforeSave = undefined;
    await other?.();
    const files: Files = { ...gist?.versions[0].files };
    for (const [name, change] of Object.entries<Change>(body.files)) {
      if (name.includes("/")) return fail(422, "Validation Failed");
      if (change === null) {
        if (!(name in files)) return fail(422, "Validation Failed");
        delete files[name];
      } else if (!change.content?.trim()) return fail(422, "Validation Failed");
      else files[name] = change.content;
    }
    const target = gist ?? {
      id: randomUUID().replaceAll("-", ""),
      owner: this.login,
      description: "",
      public: body.public,
      updated: "",
      versions: [],
    };
    target.description = body.description;
    this.gists.set(target.id, target);
    this.#save(target, files);
    return this.#answer(target, undefined, gist ? 200 : 201);
  };
}
