import type { SyncState, Workspace } from "../model.ts";
import { freeWorkspaceName, startFile } from "../workspace.ts";
import { readContents, type Content } from "./content.ts";
import { newRemote, type Gists, type Remote } from "./gists.ts";
import { GitHubError } from "./github.ts";
import { applyMerge, planMerge, type Merged } from "./merge.ts";

// One sync: read the account's Gists, bring their changes here, then send ours.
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
  // How many workspaces were saved to GitHub.
  sent: number;
  conflicts: Merged["conflicts"];
  added: string[];
  renamed: { from: string; to: string }[];
  // Files on GitHub that Clover can't open.
  skipped: string[];
};
type Link = {
  index: number;
  w: Workspace;
  remote: Remote;
  base?: SyncState;
};
const attempts = 4;

export async function sync(
  gists: Gists,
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
  // Keep our own copy in step with the host, for another attempt.
  let current = workspaces;
  const update: Host["update"] = (index, change) => {
    current = current.with(index, change(current[index]));
    host.update(index, change);
  };
  for (let attempt = 1; ; attempt++) {
    const remotes = await gists.list(
      current.flatMap((w) => w.sync?.gist ?? []),
    );
    const { links, unclaimed } = await match(
      current,
      remotes,
      {
        ...host,
        update,
      },
      report,
    );
    report.skipped = remotes.flatMap((remote) => remote.blocked);
    if (unclaimed.length) {
      const added = unclaimed.map(receive);
      report.added.push(...added.map((w) => w.name));
      current = [...current, ...added];
      host.add(added);
    }
    // One workspace that can't be saved must not hold up the others.
    let problem: GitHubError | undefined;
    for (const link of links)
      try {
        await syncWorkspace(gists, link, update, report);
      } catch (error) {
        const own =
          error instanceof GitHubError &&
          ["moved", "other", "missing"].includes(error.failure);
        if (!own) throw error;
        problem = error;
      }
    if (!problem) return report;
    if (problem.failure !== "moved" || attempt === attempts) throw problem;
  }
}

async function syncWorkspace(
  gists: Gists,
  { index, w, remote, base }: Link,
  update: Host["update"],
  report: SyncReport,
) {
  const steps = planMerge(await readContents(w), base?.files ?? {}, remote);
  const merged = applyMerge(w, { steps, remote, base });
  if (merged.workspace !== w)
    update(index, (old) => applyMerge(old, { steps, remote, base }).workspace);
  report.received.push(...merged.received);
  report.conflicts.push(...merged.conflicts);

  const mine = await readContents(merged.workspace);
  const saved = await gists.save(remote, merged.workspace, mine);
  if (!saved?.id) return;
  report.sent++;
  const gist = saved.id;
  update(index, (old) => noteSaved(old, gist, merged.workspace, mine, remote));
}

// Remember what was sent. The workspace may have changed again meanwhile, which
// the next sync then sees as a new edit.
function noteSaved(
  old: Workspace,
  gist: string,
  sent: Workspace,
  mine: Map<string, Content>,
  remote: Remote,
): Workspace {
  // A deleted Gist gets a successor, which starts from nothing.
  const files = old.sync?.gist === gist ? { ...old.sync.files } : {};
  for (const path of remote.files.keys())
    if (!mine.has(path)) delete files[path];
  for (const [path, { hash }] of mine)
    if (!remote.blocked.includes(path) && remote.files.get(path)?.hash !== hash)
      files[path] = hash;
  return {
    ...old,
    sync: { gist, name: sent.name, folders: sent.folders ?? [], files },
  };
}

// Pair each local workspace with its Gist, or prepare a new one.
async function match(
  workspaces: Workspace[],
  remotes: Remote[],
  host: Host,
  report: SyncReport,
) {
  const unclaimed = [...remotes];
  const claim = (remote?: Remote) => {
    if (remote) unclaimed.splice(unclaimed.indexOf(remote), 1);
    return remote;
  };
  const known = workspaces.map((w) =>
    claim(unclaimed.find((remote) => remote.id === w.sync?.gist)),
  );
  const links: Link[] = [];
  for (const [index, w] of workspaces.entries()) {
    const linked = known[index];
    if (linked) {
      links.push({ index, w, remote: linked, base: w.sync });
      continue;
    }
    const mine = await readContents(w);
    // A new device: treat its example as already synced, so that the user's real
    // code replaces it instead of being stored next to it.
    const example = !w.sync && host.isUntouched(w);
    const remote = claim(
      unclaimed.find((other) => other.name === w.name && equal(mine, other)) ??
        (example
          ? (unclaimed.find((other) => other.name === w.name) ?? unclaimed[0])
          : undefined),
    );
    if (remote) {
      const files = Object.fromEntries(
        [...mine].map(([path, { hash }]) => [path, hash]),
      );
      const base = { gist: remote.id!, name: w.name, folders: [], files };
      links.push({ index, w, remote, base });
      continue;
    }
    // New, or its Gist was deleted. Upload it: a missing Gist never deletes work
    // from the device.
    const name = freeWorkspaceName(
      w.name,
      remotes.map((other) => other.name),
    );
    if (name !== w.name) {
      report.renamed.push({ from: w.name, to: name });
      host.update(index, (old) => ({ ...old, name }));
    }
    links.push({ index, w: { ...w, name }, remote: newRemote(name) });
  }
  return { links, unclaimed };
}

const equal = (mine: Map<string, Content>, { files }: Remote) =>
  mine.size === files.size &&
  [...mine].every(([path, { hash }]) => files.get(path)?.hash === hash);

function receive(remote: Remote): Workspace {
  const empty = { name: remote.name, files: [], tabs: [], active: "" };
  const steps = planMerge(new Map(), {}, remote);
  const { workspace } = applyMerge(empty, { steps, remote, base: undefined });
  const start = startFile(workspace.files);
  return start
    ? { ...workspace, active: start.id, tabs: [start.id] }
    : workspace;
}
