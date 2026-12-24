import type { OpenedRepository, Workspace } from "../model.ts";
import type { Repository } from "../sync/github.ts";
import { pullChanges, type Pull } from "./pull.ts";

// The name Git would accept for what the user typed. Empty if nothing is left.
export const branchName = (text: string) =>
  text
    .trim()
    .replace(/[\s\p{Cc}~^:?*[\]\\]+|@\{/gu, "-")
    .replace(/\.{2,}/g, ".")
    .split("/")
    .map((part) => part.replace(/^[.-]+|(\.lock|\.)+$/g, ""))
    .filter(Boolean)
    .join("/")
    .replace(/^(@|HEAD)$/, "");

// Turn the workspace into the branch of `repository`. Changes that are not
// committed come along, on top of that branch.
export async function switchBranch(
  repository: Repository,
  current: () => Workspace,
  opened: OpenedRepository,
): Promise<Pull> {
  const pull = await pullChanges(repository, current, opened);
  if (pull) return pull;
  // Both branches are at the same commit, so no file differs.
  const { branch } = repository.connection;
  return {
    files: current().files,
    apply: (w) => ({ ...w, repository: { ...opened, branch } }),
    report: { received: [], copies: [], deletedThere: [], deletedHere: [] },
  };
}

// The new branch starts at the commit the workspace is based on. All files stay
// as they are, and so do changes that are not committed.
export async function createBranch(
  repository: Repository,
  opened: OpenedRepository,
  name: string,
) {
  await repository.createBranch(name, opened.commit);
  return (w: Workspace): Workspace =>
    w.repository?.id === opened.id && w.repository.branch === opened.branch
      ? { ...w, repository: { ...w.repository, branch: name } }
      : w;
}
