import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { OpenedRepository, Workspace } from "../model";
import type { Notify } from "../notice";
import { createBranch, switchBranch } from "../repositories/branches";
import { listChanges } from "../repositories/commit";
import { forReading, withKeys } from "../repositories/keys";
import type { Pull } from "../repositories/pull";
import { err } from "../runtime/protocol";
import type { Repository } from "../sync/github";
import { t } from "../i18n/translate";

// The branches of the repository that the workspace holds.
export function useBranches({
  opened,
  keys,
  workspaces,
  current,
  sessionFor,
  show,
  openBeside,
  receive,
  setWorkspace,
  blocked,
  setBusy,
  setError,
  notify,
}: {
  opened?: OpenedRepository;
  keys: string[];
  // Every workspace that holds a repository.
  workspaces: Workspace[];
  // The workspace as it is now. The user can type during a download.
  current: () => Workspace;
  sessionFor: (
    token: string,
    opened: OpenedRepository,
    expect?: boolean,
  ) => Repository;
  show: (w: Workspace) => void;
  // Opens a branch as a workspace of its own and goes there.
  openBeside: (branch: string) => Promise<unknown>;
  receive: (pull: Pull) => void;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  blocked: boolean;
  setBusy: (busy?: "switching" | "creating") => void;
  setError: (error: string) => void;
  notify: Notify;
}) {
  const [found, setFound] = useState<string[]>();
  const [listError, setListError] = useState("");
  const request = useRef(0);

  async function load() {
    if (!opened) return;
    const id = ++request.current;
    setListError("");
    try {
      const names = await withKeys(forReading(keys), (token) =>
        sessionFor(token, opened, false).branches(),
      );
      if (id === request.current) setFound(names);
    } catch (problem) {
      if (id === request.current) setListError(err(problem));
    }
  }

  // Without `changes`, answers "ask" if there is uncommitted work, and does
  // nothing yet: the user decides where it goes.
  async function switchTo(
    branch: string,
    changes?: "leave" | "bring",
  ): Promise<"ask" | undefined> {
    if (!opened || blocked || branch === opened.branch) return;
    // It may have uncommitted work of its own, so never open it twice.
    const held = workspaces.find(
      ({ repository }) =>
        repository!.id === opened.id && repository!.branch === branch,
    );
    if (held) return void show(held);
    setBusy("switching");
    try {
      if (!changes && (await listChanges(current(), opened)).length)
        return "ask";
      if (changes === "leave") {
        await openBeside(branch);
        return;
      }
      const target = { ...opened, branch };
      receive(
        await withKeys(forReading(keys), (token) =>
          switchBranch(sessionFor(token, target, false), current, opened),
        ),
      );
      notify(t("Switched to {branch}", { branch }));
    } catch (problem) {
      setError(err(problem));
    } finally {
      setBusy(undefined);
    }
  }

  // Fails with an explanation for the user.
  async function create(name: string) {
    if (!opened) return;
    setBusy("creating");
    try {
      const apply = await withKeys(keys, (token) =>
        createBranch(sessionFor(token, opened, false), opened, name),
      );
      setWorkspace(apply);
      setFound((names) => names && [...names, name]);
      notify(t("Created {name} and switched to it", { name }));
    } finally {
      setBusy(undefined);
    }
  }

  return { found, listError, load, switchTo, create, blocked };
}
