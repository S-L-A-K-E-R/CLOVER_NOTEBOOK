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
  commitMessage,
  listChanges,
  recordCommit,
  type Change,
  type CommitText,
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
import { freeWorkspaceName } from "../workspace";
import type { RepositoryKeys } from "./useRepositoryKeys";
import type { Notify } from "../notice";
import { plural, t } from "../i18n/translate.ts";

const noText: CommitText = { title: "", description: "" };

// Opens repositories as workspaces, and commits the current one.
export function useRepository({
  keys,
  fetcher,
  workspace,
  others,
  busy: running,
  setWorkspace,
  addOther,
  switchTo,
  onReceive,
  notify,
}: {
  keys: RepositoryKeys;
  fetcher: Fetch;
  workspace: Workspace;
  others: Project[];
  // Whether a program runs. The workspace can't be switched then.
  busy: boolean;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  // Keeps a workspace without showing it.
  addOther: (project: Project) => void;
  switchTo: (project: Project) => void;
  // Files changed under the editor.
  onReceive: () => void;
  notify: Notify;
}) {
  const [changes, setChanges] = useState<Change[]>([]);
  const [text, setText] = useState(noText);
  const [busy, setBusy] = useState<"committing" | "getting">();
  // Whether the last commit was refused because GitHub has newer changes.
  const [behind, setBehind] = useState(false);
  const [report, setReport] = useState<PullReport>();
  const [error, setError] = useState("");
  const [opening, setOpening] = useState<{
    path: string;
    done: number;
    total: number;
  }>();
  const [openError, setOpenError] = useState("");
  const download = useRef<AbortController>(undefined);
  // Another workspace replaces this one, and what is known here gets old.
  useEffect(() => () => download.current?.abort(), []);
  // Opening takes a while. Use the workspaces as they are when it ends.
  const live = useRef({ workspace, others, running, switchTo });
  live.current = { workspace, others, running, switchTo };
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

  const workspaces = useMemo(
    () =>
      [workspace, ...others.map((project) => project.workspace)].filter(
        (w) => w.repository,
      ),
    [workspace, others],
  );
  function show(w: Workspace) {
    const project = others.find((project) => project.workspace === w);
    if (project) switchTo(project);
  }

  // Goes to the workspace that already holds the repository, unless the user
  // asks for another copy.
  async function open(path: string, copy = false) {
    if (download.current) return;
    setOpenError("");
    const held = workspaces.find(
      (w) => w.repository!.path.toLowerCase() === path.toLowerCase(),
    );
    if (held && !copy) return show(held);
    const abort = new AbortController();
    const { signal } = abort;
    download.current = abort;
    setOpening({ path, done: 0, total: 0 });
    try {
      const next = await withKeys(forReading(keys.all), async (token) => {
        const info = await findRepository(token, path, fetcher, signal);
        const session = new Repository({ token, ...info }, fetcher, "open");
        return openRepository(
          session.withSignal(signal),
          info,
          [],
          // Files can still arrive after a cancelled or failed download.
          (done, total) =>
            download.current === abort && setOpening({ path, done, total }),
        );
      });
      signal.throwIfAborted();
      // The user can keep working during the download. Look at the names now.
      const { workspace, others, running, switchTo } = live.current;
      const names = [workspace, ...others.map((p) => p.workspace)].map(
        (w) => w.name,
      );
      const opened: Project = {
        workspace: { ...next, name: freeWorkspaceName(next.name, names) },
        versions: [],
      };
      if (running) {
        addOther(opened);
        notify(
          t("{name} is ready under GitHub", { name: opened.workspace.name }),
        );
      } else switchTo(opened);
    } catch (problem) {
      if (!signal.aborted) setOpenError(err(problem));
    } finally {
      if (download.current === abort) {
        download.current = undefined;
        setOpening(undefined);
      }
    }
  }
  function cancelOpening() {
    download.current?.abort();
    download.current = undefined;
    setOpening(undefined);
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
          commitMessage(text),
        ),
      );
      setWorkspace((old) => recordCommit(old, next));
      setText(noText);
      setReport(undefined);
      notify(t("Committed to {branch} on GitHub", { branch: next.branch }));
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
      if (!pull)
        return notify(t("You already have the newest version"), "hint");
      setWorkspace((old) => (old.files === pull.files ? pull.apply(old) : old));
      onReceive();
      const { length } = pull.report.received;
      notify(
        length
          ? t("Received {files} from GitHub", {
              files:
                length === 1
                  ? pull.report.received[0]
                  : plural(length, "{count} file", "{count} files"),
            })
          : t("Received the newest version from GitHub"),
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
    text,
    setText,
    busy,
    error,
    behind,
    report,
    conflicts,
    open,
    opening,
    openError,
    cancelOpening,
    commit,
    getChanges,
    current: workspace,
    // Every workspace that holds a repository.
    workspaces,
    show,
  };
}
export type RepositoryState = ReturnType<typeof useRepository>;
