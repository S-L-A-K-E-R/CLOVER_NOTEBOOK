import {
  decodeNotebook,
  uid,
  type SyncState,
  type Workspace,
} from "../model.ts";
import { basename } from "../paths.ts";
import { freeWorkspaceName, startFile } from "../workspace.ts";
import { blobSha, hashKind, type HashKind } from "./blob.ts";
import {
  GitHubError,
  type FileChange,
  type Repository,
  type TreeEntry,
} from "./github.ts";
import {
  applyMerge,
  planMerge,
  readContents,
  type Incoming,
  type Merged,
} from "./merge.ts";
import {
  describe,
  description,
  newRemote,
  readWorkspaces,
  type RemoteWorkspace,
} from "./remote.ts";

// One sync: read GitHub, bring its changes here, then send ours as one commit.
// Stopping at any point is safe. What was already done shows up as "both sides
// agree" the next time.

export type Update = (old: Workspace) => Workspace;
export type Host = {
  // Change one of the workspaces passed to sync, by its position. The update runs
  // on the workspace as it is then, which can be newer than the one passed.
  update: (index: number, change: Update) => void;
  // Workspaces that only existed on GitHub.
  add: (workspaces: Workspace[]) => void;
  // Whether a workspace is still the example every new device starts with.
  isUntouched: (w: Workspace) => boolean;
};
export type SyncReport = {
  received: string[];
  sent: number;
  conflicts: Merged["conflicts"];
  added: string[];
  renamed: { from: string; to: string }[];
  // Files or folders on GitHub that Clover could not open.
  skipped: string[];
};
const attempts = 4;
const parallelDownloads = 6;

export async function sync(
  repository: Repository,
  workspaces: Workspace[],
  host: Host,
): Promise<SyncReport> {
  const report: SyncReport = {
    received: [],
    sent: 0,
    conflicts: [],
    added: [],
    renamed: [],
    skipped: [],
  };
  let current = workspaces;
  for (let attempt = 1; ; attempt++) {
    try {
      await syncOnce(
        repository,
        current,
        {
          ...host,
          // Keep our own copy in step, for another attempt.
          update(index, change) {
            current = current.with(index, change(current[index]));
            host.update(index, change);
          },
          add(added) {
            current = [...current, ...added];
            host.add(added);
          },
        },
        report,
      );
      return report;
    } catch (error) {
      const moved = error instanceof GitHubError && error.failure === "moved";
      if (!moved || attempt === attempts) throw error;
    }
  }
}

type Link = {
  index: number;
  w: Workspace;
  remote: RemoteWorkspace;
  base?: SyncState;
};

async function syncOnce(
  repository: Repository,
  workspaces: Workspace[],
  host: Host,
  report: SyncReport,
) {
  const id = repository.connection.repository;
  const head = await repository.head();
  const kind = hashKind(head.commit);
  const { workspaces: remotes, copies } = await readWorkspaces(
    repository,
    head.entries,
  );
  report.skipped = [...copies];
  const { links, unclaimed } = await match(
    workspaces,
    remotes,
    head.entries,
    id,
    kind,
    host,
    report,
  );

  // Decide everything first, then download everything, so that a failed
  // download changes nothing.
  const plans = [];
  for (const link of links) {
    const local = await readContents(link.w, kind);
    plans.push({
      ...link,
      steps: planMerge(local, link.base?.files ?? {}, link.remote),
    });
  }
  const wanted = new Map<string, string>();
  // The same content can have two names. Check it as a notebook if one is.
  const want = (path: string, sha: string) => {
    if (!wanted.has(sha) || path.endsWith(".ccnb")) wanted.set(sha, path);
  };
  for (const { steps } of plans)
    for (const step of steps)
      if (step.action !== "settle" && step.sha !== undefined)
        want(step.path, step.sha);
  for (const remote of unclaimed)
    for (const [path, sha] of remote.files) want(path, sha);
  const incoming = await download(repository, wanted);

  const changes: FileChange[] = [];
  const sent: { index: number; state: SyncState; paths: string[] }[] = [];
  for (const { index, w, remote, base, steps } of plans) {
    const options = { steps, remote, incoming, base, repository: id };
    const merged = applyMerge(w, options);
    if (merged.workspace !== w)
      host.update(index, (old) => applyMerge(old, options).workspace);
    report.received.push(...merged.received);
    report.conflicts.push(...merged.conflicts);

    const unopened = new Set(
      steps
        .filter(
          (step) =>
            step.action !== "settle" &&
            step.sha !== undefined &&
            !incoming.has(step.sha),
        )
        .map((step) => step.path),
    );
    report.skipped.push(...unopened, ...remote.blocked);
    const mine = await readContents(merged.workspace, kind);
    const files: Record<string, string> = {};
    const paths: string[] = [];
    const put = (path: string, content?: string) =>
      changes.push({ path: remote.folder + "/" + path, content });
    for (const [path, { sha, text }] of mine) {
      if (unopened.has(path) || remote.blocked.has(path)) continue;
      files[path] = sha;
      if (remote.files.get(path) === sha) continue;
      paths.push(path);
      put(path, text);
    }
    for (const path of remote.files.keys())
      if (!mine.has(path) && !unopened.has(path)) {
        paths.push(path);
        put(path);
      }
    const text = describe(remote.id, merged.workspace.name, merged.workspace);
    if ((await blobSha(text, kind)) !== remote.descriptionSha)
      put(description, text);
    sent.push({
      index,
      paths,
      state: {
        ...merged.workspace.sync!,
        name: merged.workspace.name,
        folders: merged.workspace.folders ?? [],
        files,
      },
    });
  }

  if (unclaimed.length) {
    const added = unclaimed.map((remote) => receive(remote, incoming, id));
    for (const remote of unclaimed)
      for (const [path, sha] of remote.files)
        if (!incoming.has(sha)) report.skipped.push(path);
    report.added.push(...added.map((w) => w.name));
    host.add(added);
  }

  if (!changes.length) return;
  await repository.commit(head, changes, message(changes));
  report.sent += changes.length;
  for (const { index, state, paths } of sent)
    host.update(index, (old) => {
      const files = { ...old.sync?.files };
      for (const path of paths)
        if (Object.hasOwn(state.files, path)) files[path] = state.files[path];
        else delete files[path];
      return {
        ...old,
        sync: { ...state, files },
      };
    });
}

// Pair each local workspace with its counterpart on GitHub, or give it one.
async function match(
  workspaces: Workspace[],
  remotes: RemoteWorkspace[],
  entries: TreeEntry[],
  repository: number,
  kind: HashKind,
  host: Host,
  report: SyncReport,
) {
  const unclaimed = [...remotes];
  const links: Link[] = [];
  const claim = (remote?: RemoteWorkspace) => {
    if (remote) unclaimed.splice(unclaimed.indexOf(remote), 1);
    return remote;
  };
  const known = workspaces.map((w) =>
    claim(unclaimed.find((remote) => remote.id === w.sync?.id)),
  );
  for (const [index, w] of workspaces.entries()) {
    let remote = known[index];
    // The last sync only says something about the repository it happened with.
    let base = w.sync?.repository === repository ? w.sync : undefined;
    if (!remote) {
      const mine = await readContents(w, kind);
      // A new device: treat its example as already synced, so that the user's
      // real code replaces it instead of being stored next to it.
      const example = !w.sync && host.isUntouched(w);
      remote = claim(
        unclaimed.find((r) => r.name === w.name && equal(mine, r)) ??
          (example
            ? (unclaimed.find((r) => r.name === w.name) ?? unclaimed[0])
            : undefined),
      );
      if (remote)
        base = {
          id: remote.id,
          repository,
          name: w.name,
          folders: [],
          files: Object.fromEntries(
            [...mine].map(([path, { sha }]) => [path, sha]),
          ),
        };
    }
    if (remote) {
      links.push({ index, w, remote, base });
      continue;
    }
    // New to this repository, or its folder was removed there. Upload it: a
    // missing folder never deletes a whole workspace from the device.
    const name = w.sync
      ? w.name
      : freeWorkspaceName(
          w.name,
          remotes.map((other) => other.name),
        );
    if (name !== w.name) {
      report.renamed.push({ from: w.name, to: name });
      host.update(index, (old) => ({ ...old, name }));
    }
    const renamed = name === w.name ? w : { ...w, name };
    const id = links.some((link) => link.remote.id === w.sync?.id)
      ? uid()
      : w.sync?.id;
    links.push({
      index,
      w: renamed,
      remote: newRemote(
        renamed,
        id,
        entries,
        links.map((link) => link.remote.folder),
      ),
    });
  }
  return { links, unclaimed };
}

const equal = (
  mine: Map<string, { sha: string }>,
  { files }: RemoteWorkspace,
) =>
  mine.size === files.size &&
  [...mine].every(([path, { sha }]) => files.get(path) === sha);

async function download(repository: Repository, wanted: Map<string, string>) {
  const incoming = new Map<string, Incoming>();
  const queue = [...wanted];
  async function work() {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [sha, path] = next;
      let text;
      try {
        text = await repository.read(sha);
        if (path.endsWith(".ccnb")) decodeNotebook(text);
      } catch (error) {
        // Not text, or not a notebook: leave it on GitHub. Anything else, such as
        // a lost connection, stops the sync.
        if (
          error instanceof GitHubError ||
          (error as Error).name === "AbortError"
        )
          throw error;
        continue;
      }
      incoming.set(sha, { sha, text });
    }
  }
  await Promise.all(Array.from({ length: parallelDownloads }, work));
  return incoming;
}

function receive(
  remote: RemoteWorkspace,
  incoming: Map<string, Incoming>,
  repository: number,
): Workspace {
  const empty = { name: remote.name, files: [], tabs: [], active: "" };
  const { workspace } = applyMerge(empty, {
    steps: planMerge(new Map(), {}, remote),
    remote,
    incoming,
    base: undefined,
    repository,
  });
  const start = startFile(workspace.files);
  return start
    ? { ...workspace, active: start.id, tabs: [start.id] }
    : workspace;
}

function message(changes: FileChange[]) {
  const names = changes
    .map(({ path }) => basename(path))
    .filter((name) => name !== description);
  if (!names.length) return "Update workspace details from Clover";
  const [first] = names;
  return names.length === 1
    ? `Update ${first} from Clover`
    : `Update ${first} and ${names.length - 1} more from Clover`;
}
