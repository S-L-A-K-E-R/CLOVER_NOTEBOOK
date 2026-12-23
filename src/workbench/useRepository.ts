import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { OpenedRepository, Workspace } from "../model";
import {
  commitChanges,
  listChanges,
  recordCommit,
  type Change,
} from "../repositories/commit";
import { filesWithConflicts } from "../repositories/conflicts";
import { forReading, withKeys } from "../repositories/keys";
import { openRepository } from "../repositories/open";
import { pullChanges, type PullReport } from "../repositories/pull";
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
import type { Notify } from "../notice";

// Opens repositories as workspaces, and commits the current one.
export function useRepository({
  keys,
  fetcher,
  workspace,
  others,
  setWorkspace,
  switchTo,
  onReceive,
  notify,
}: {
  keys: RepositoryKeys;
  fetcher: Fetch;
  workspace: Workspace;
  others: Project[];
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  switchTo: (project: Project) => void;
  // Files changed under the editor.
  onReceive: () => void;
  notify: Notify;
}) {
  const [changes, setChanges] = useState<Change[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"committing" | "getting">();
  // Whether the last commit was refused because GitHub has newer changes.
  const [behind, setBehind] = useState(false);
  const [report, setReport] = useState<PullReport>();
  const [error, setError] = useState("");
  // Opening takes a while. Use the workspaces as they are when it ends.
  const live = useRef({ workspace, others, switchTo });
  live.current = { workspace, others, switchTo };
  // Kept between commits, because GitHub's answers can lag behind the last one.
  const sessions = useRef(new Map<string, Repository>());

  const { repository, files } = workspace;
  const conflicts = useMemo(
    () => (repository ? filesWithConflicts(files) : []),
    [repository, files],
  );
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

  function sessionFor(token: string, opened: OpenedRepository, expect = true) {
    const { id, path, branch, isPrivate } = opened;
    const connection: Connection = {
      token,
      repository: id,
      path,
      branch,
      // Getting changes from a repository that became public harms nobody.
      isPrivate: expect ? isPrivate : undefined,
    };
    let session = sessions.current.get(token);
    if (!session) {
      session = new Repository(connection, fetcher, "open");
      sessions.current.set(token, session);
    }
    session.connection = connection;
    return session;
  }

  async function commit() {
    if (!repository || busy) return;
    setBusy("committing");
    setError("");
    setBehind(false);
    try {
      const next = await withKeys(keys.all, (token) =>
        commitChanges(
          sessionFor(token, repository),
          live.current.workspace,
          repository,
          message.trim(),
        ),
      );
      setWorkspace((old) => recordCommit(old, next));
      setMessage("");
      setReport(undefined);
      notify(`Committed to ${next.branch} on GitHub`);
    } catch (problem) {
      setError(err(problem));
      const failure = problem instanceof GitHubError && problem.failure;
      setBehind(failure === "moved");
      // The panel now says that it is public, and the user can decide.
      if (failure === "public")
        setWorkspace((old) =>
          recordCommit(old, { ...repository, isPrivate: false }),
        );
    } finally {
      setBusy(undefined);
    }
  }

  async function getChanges() {
    if (!repository || busy) return;
    setBusy("getting");
    setError("");
    setBehind(false);
    try {
      const pull = await withKeys(forReading(keys.all), (token) =>
        pullChanges(
          sessionFor(token, repository, false),
          () => live.current.workspace,
          repository,
        ),
      );
      setReport(pull?.report);
      if (!pull) return notify("You already have the newest version", "hint");
      setWorkspace((old) => (old.files === pull.files ? pull.apply(old) : old));
      onReceive();
      const { length } = pull.report.received;
      notify(
        length === 1
          ? `Got ${pull.report.received[0]} from GitHub`
          : `Got ${length || "the newest"} ${length ? "files" : "version"} from GitHub`,
      );
    } catch (problem) {
      setError(err(problem));
    } finally {
      setBusy(undefined);
    }
  }

  return {
    opened: repository,
    connected: keys.all.length > 0,
    changes,
    message,
    setMessage,
    busy,
    error,
    behind,
    report,
    conflicts,
    open,
    commit,
    getChanges,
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
