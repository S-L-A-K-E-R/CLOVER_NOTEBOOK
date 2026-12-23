import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { Workspace } from "../model";
import {
  commitChanges,
  listChanges,
  recordCommit,
  type Change,
} from "../repositories/commit";
import { forReading, withKeys } from "../repositories/keys";
import { openRepository } from "../repositories/open";
import { err } from "../runtime/protocol";
import type { Project } from "../storage";
import {
  findRepository,
  GitHubError,
  Repository,
  type Connection,
  type Fetch,
} from "../sync/github";
import type { RepositoryKeys } from "./useRepositoryKeys";

// Opens repositories as workspaces, and commits the current one.
export function useRepository({
  keys,
  fetcher,
  workspace,
  others,
  setWorkspace,
  switchTo,
  notify,
}: {
  keys: RepositoryKeys;
  fetcher: Fetch;
  workspace: Workspace;
  others: Project[];
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  switchTo: (project: Project) => void;
  notify: (message: string) => void;
}) {
  const [changes, setChanges] = useState<Change[]>([]);
  const [message, setMessage] = useState("");
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState("");
  // Opening takes a while. Use the workspaces as they are when it ends.
  const live = useRef({ workspace, others, switchTo });
  live.current = { workspace, others, switchTo };
  // Kept between commits, because GitHub's answers can lag behind the last one.
  const sessions = useRef(new Map<string, Repository>());

  const { repository, files } = workspace;
  useEffect(() => {
    if (!repository) return;
    let current = true;
    listChanges(live.current.workspace, repository).then(
      (next) => current && setChanges(next),
      (problem) => current && setError(err(problem)),
    );
    return () => {
      current = false;
    };
  }, [repository, files]);

  async function open(
    path: string,
    onProgress: (done: number, total: number) => void,
    signal: AbortSignal,
  ) {
    const next = await withKeys(forReading(keys.all), async (token) => {
      const info = await findRepository(token, path, fetcher, signal);
      const session = new Repository({ token, ...info }, fetcher, "open");
      const { workspace, others } = live.current;
      return openRepository(
        session.withSignal(signal),
        info,
        [workspace, ...others.map((p) => p.workspace)].map((w) => w.name),
        onProgress,
      );
    });
    signal.throwIfAborted();
    live.current.switchTo({ workspace: next, versions: [] });
  }

  async function commit() {
    if (!repository || committing) return;
    setCommitting(true);
    setError("");
    const { id, path, branch, isPrivate } = repository;
    try {
      const next = await withKeys(keys.all, (token) => {
        const connection: Connection = {
          token,
          repository: id,
          path,
          branch,
          isPrivate,
        };
        let session = sessions.current.get(token);
        if (!session) {
          session = new Repository(connection, fetcher, "open");
          sessions.current.set(token, session);
        }
        session.connection = connection;
        return commitChanges(
          session,
          live.current.workspace,
          repository,
          message.trim(),
        );
      });
      setWorkspace((old) => recordCommit(old, next));
      setMessage("");
      notify(`Committed to ${branch} on GitHub`);
    } catch (problem) {
      setError(err(problem));
      // The panel now says that it is public, and the user can decide.
      if (problem instanceof GitHubError && problem.failure === "public")
        setWorkspace((old) =>
          recordCommit(old, { ...repository, isPrivate: false }),
        );
    } finally {
      setCommitting(false);
    }
  }

  return {
    opened: repository,
    connected: keys.all.length > 0,
    changes,
    message,
    setMessage,
    committing,
    error,
    open,
    commit,
    // Workspaces that already hold this repository.
    copiesOf: (path: string) =>
      [workspace, ...others.map((project) => project.workspace)].filter(
        (w) => w.repository?.path.toLowerCase() === path.toLowerCase(),
      ),
    show(w: Workspace) {
      const project = others.find((project) => project.workspace === w);
      if (project) switchTo(project);
    },
  };
}
export type RepositoryState = ReturnType<typeof useRepository>;
