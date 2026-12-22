import {
  allFolders,
  decodeNotebook,
  MAX_FILE,
  validFolder,
  validPath,
  type Workspace,
} from "../model.ts";
import { isInside } from "../paths.ts";
import { contentOf, type Content } from "./content.ts";
import { GitHubError, type GitHub } from "./github.ts";

// Each workspace is one secret Gist. A Gist is a flat list of text files, so the
// rest goes into a description file: the workspace's name, its empty folders, and
// files with nothing to show, which Gists refuse.

const descriptionFile = ".clover.json";
const format = "clover-workspace";
const maxFiles = 300;
// GitHub's times have whole seconds. Two saves in one second look the same.
const settleTime = 5_000;

export type Remote = {
  // The Gist, or undefined until the workspace is sent for the first time.
  id?: string;
  name: string;
  folders: string[];
  files: Map<string, Content>;
  // Files Clover can't open. They must not look deleted.
  blocked: string[];
  // What the Gist holds, by its own file names. It differs from the fields above
  // only after another device saved at the same moment: see save().
  stored: Map<string, string>;
  version?: string;
};
type Gist = {
  id: string;
  updated_at: string;
  owner?: { login: string };
  truncated?: boolean;
  files: Record<
    string,
    { content?: string; truncated?: boolean; raw_url: string; size: number }
  >;
  history?: { version: string }[];
};

type Seen = {
  remote: Remote;
  updated: string;
  since: number;
  // Holds another device's save that ours may have replaced. Merge with it before
  // reading the Gist again.
  missed: boolean;
};

// "/" is not allowed in a Gist's file names.
const encodeName = (path: string) =>
  path.replaceAll("%", "%25").replaceAll("/", "%2F");
const decodeName = (name: string) =>
  name.replaceAll("%2F", "/").replaceAll("%25", "%");

export const newRemote = (name: string): Remote => ({
  name,
  folders: [],
  files: new Map(),
  blocked: [],
  stored: new Map(),
});

export class Gists {
  #github: GitHub;
  #login: string;
  // The latest state of each Gist this session has seen.
  #seen = new Map<string, Seen>();
  constructor(github: GitHub, login: string) {
    this.#github = github;
    this.#login = login;
  }

  // Every workspace in the account, latest first. `linked` names Gists that must
  // be looked up even if GitHub's list does not show them yet.
  async list(linked: string[]): Promise<Remote[]> {
    const found: { id: string; updated: string }[] = [];
    for (let page = 1; ; page++) {
      const gists: Gist[] = await this.#github.json(
        `/gists?per_page=100&page=${page}`,
      );
      for (const gist of gists)
        if (Object.hasOwn(gist.files, descriptionFile))
          found.push({ id: gist.id, updated: gist.updated_at });
      if (gists.length < 100) break;
    }
    found.sort((a, b) => b.updated.localeCompare(a.updated));
    const remotes: Remote[] = [];
    for (const { id, updated } of found)
      remotes.push(await this.#latest(id, updated));
    for (const id of new Set(linked)) {
      if (found.some((gist) => gist.id === id)) continue;
      const remote = await this.#find(id);
      if (remote) remotes.push(remote);
    }
    return remotes;
  }

  async #latest(id: string, updated: string) {
    const seen = this.#seen.get(id);
    if (seen?.missed) return seen.remote;
    if (seen) {
      // The list can lag behind a save. Older than what we know means no news.
      if (updated < seen.updated) return seen.remote;
      if (updated === seen.updated && Date.now() - seen.since > settleTime)
        return seen.remote;
    }
    return this.#keep(await this.#github.json("/gists/" + id));
  }
  async #find(id: string) {
    try {
      const gist: Gist = await this.#github.json("/gists/" + id);
      // Any account can open a Gist by its address, but only its owner can save.
      if (gist.owner?.login !== this.#login) return;
      return await this.#keep(gist);
    } catch (error) {
      if (error instanceof GitHubError && error.failure === "missing") return;
      throw error;
    }
  }
  async #keep(gist: Gist, missed?: Remote) {
    const seen = this.#seen.get(gist.id);
    const same = seen?.updated === gist.updated_at;
    if (seen && gist.updated_at < seen.updated && !missed) return seen.remote;
    const next = missed ?? (await this.#read(gist));
    this.#seen.set(gist.id, {
      remote: next,
      updated: gist.updated_at,
      since: same ? seen.since : Date.now(),
      missed: !!missed,
    });
    return next;
  }

  async #read(gist: Gist): Promise<Remote> {
    // A partial list would make the missing files look deleted.
    if (gist.truncated)
      throw new GitHubError("other", tooManyFiles(descriptionFile));
    const contents = new Map<string, string>();
    for (const [name, file] of Object.entries(gist.files))
      contents.set(
        name,
        file.truncated || file.content === undefined
          ? await this.#github.raw(file.raw_url)
          : file.content,
      );
    const description = readDescription(contents.get(descriptionFile), gist.id);
    const files = new Map<string, Content>();
    const blocked: string[] = [];
    const taken = new Set<string>();
    const texts = [
      ...[...contents]
        .filter(([name]) => name !== descriptionFile)
        .map(([name, text]) => [decodeName(name), text]),
      ...Object.entries(description.blank),
    ];
    for (const [path, text] of texts) {
      // Clover treats Main.c and main.c as the same name.
      if (taken.has(path.toLowerCase()) || !canOpen(path, text))
        blocked.push(path);
      else files.set(path, await contentOf(text));
      taken.add(path.toLowerCase());
    }
    return {
      id: gist.id,
      name: description.name,
      folders: description.folders,
      files,
      blocked,
      stored: contents,
      version: gist.history?.[0]?.version,
    };
  }

  // Make the Gist hold this workspace. Returns undefined if it already does.
  async save(remote: Remote, w: Workspace, files: Map<string, Content>) {
    const wanted = new Map<string, string>();
    const blank: Record<string, string> = {};
    for (const [path, { text }] of files) {
      if (remote.blocked.includes(path)) continue;
      if (text.trim()) wanted.set(encodeName(path), text);
      else blank[path] = text;
    }
    wanted.set(descriptionFile, describe(w, blank));
    for (const path of remote.blocked) {
      const name = encodeName(path);
      const text = remote.stored.get(name);
      if (text !== undefined) wanted.set(name, text);
    }
    const changes: Record<string, { content: string } | null> = {};
    for (const [name, content] of wanted)
      if (remote.stored.get(name) !== content) changes[name] = { content };
    for (const name of remote.stored.keys())
      if (!wanted.has(name)) changes[name] = null;
    if (!Object.keys(changes).length) {
      if (remote.id && this.#seen.get(remote.id)?.missed)
        this.#seen.delete(remote.id);
      return;
    }
    if (wanted.size > maxFiles)
      throw new GitHubError("other", tooManyFiles(w.name));

    const body = {
      description: "Clover workspace: " + w.name,
      files: changes,
    };
    if (!remote.id) {
      const gist: Gist = await this.#github.json("/gists", {
        method: "POST",
        body: { ...body, public: false },
      });
      return this.#keep(gist);
    }
    const gist: Gist = await this.#github.json("/gists/" + remote.id, {
      method: "PATCH",
      body,
    });
    const [now, before] = gist.history ?? [];
    if (
      remote.version &&
      before &&
      now.version !== remote.version &&
      before.version !== remote.version
    ) {
      // GitHub has no "save only if unchanged". Another device saved between our
      // read and our save, and we may have replaced its files. The Gist still has
      // that version, so merge with it as if we had read it in time.
      const missed: Gist = await this.#github.json(
        `/gists/${remote.id}/${before.version}`,
      );
      const ours = await this.#read(gist);
      await this.#keep(gist, {
        ...(await this.#read(missed)),
        stored: ours.stored,
        version: ours.version,
      });
      throw new GitHubError(
        "moved",
        "Another device saved at the same moment. Sync again.",
      );
    }
    return this.#keep(gist);
  }
}

const tooManyFiles = (name: string) =>
  `${name}: a Gist holds up to ${maxFiles - 1} files, so this workspace can't be synced.`;

function canOpen(path: string, text: string) {
  if (!validPath(path) || text.length > MAX_FILE) return false;
  if (!path.endsWith(".ccnb")) return true;
  try {
    decodeNotebook(text);
    return true;
  } catch {
    return false;
  }
}

function describe(w: Workspace, blank: Record<string, string>) {
  // Sort by code unit, the same in every language, or devices would keep
  // correcting each other.
  const order = (a: string, b: string) => (a < b ? -1 : 1);
  const folders = allFolders(w)
    .filter((folder) => !w.files.some((f) => isInside(f.name, folder)))
    .sort(order);
  const sorted = Object.fromEntries(
    Object.entries(blank).sort(([a], [b]) => order(a, b)),
  );
  return (
    JSON.stringify(
      { format, version: 1, name: w.name, folders, blank: sorted },
      null,
      2,
    ) + "\n"
  );
}

function readDescription(source: string | undefined, id: string) {
  let data;
  try {
    data = JSON.parse(source ?? "");
  } catch {
    data = undefined;
  }
  if (
    data?.format !== format ||
    data.version !== 1 ||
    typeof data.name !== "string" ||
    !data.name.trim() ||
    !Array.isArray(data.folders)
  )
    // Going on could upload the same workspace a second time.
    throw new GitHubError(
      "other",
      `Clover can't read ${descriptionFile} in Gist ${id}. Reload to get the latest Clover, or restore that file on GitHub.`,
    );
  return {
    name: data.name.trim().slice(0, 48) as string,
    folders: (data.folders as unknown[]).filter(
      (folder): folder is string =>
        typeof folder === "string" && validFolder(folder),
    ),
    blank: Object.fromEntries(
      Object.entries(data.blank ?? {}).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && !entry[1].trim(),
      ),
    ),
  };
}
