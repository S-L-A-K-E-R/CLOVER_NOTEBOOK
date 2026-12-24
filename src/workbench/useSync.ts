import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { serialize, type Doc, type Workspace } from "../model";
import { starter, type Project } from "../storage";
import {
  connect,
  GitHubError,
  Repository,
  signedInKey,
  type Fetch,
} from "../sync/github";
import { sync, type SyncReport } from "../sync/sync";
import type { ConnectionState } from "./useConnection";
import type { Notify } from "../notice";
import { plural, t } from "../i18n/translate.ts";

// Send soon after the user pauses, and look for other devices' work regularly.
const pause = 8_000;
const interval = 60_000;
const limitPause = 5 * 60_000;

export type SyncStatus =
  | { state: "off" | "syncing" | "elsewhere" | "reload" }
  | { state: "synced"; at: number }
  | { state: "offline" | "failed"; message: string };

// Whether a workspace is still the example that every new browser starts with.
export function isUntouched(w: Workspace) {
  const code = (doc: Doc) => serialize(doc, false);
  const example = starter().files;
  return (
    !w.files.length ||
    (w.files.length === example.length &&
      example.every((doc) =>
        w.files.some((f) => f.name === doc.name && code(f) === code(doc)),
      ))
  );
}

export function useSync({
  connection: { connection, turn, change },
  fetcher,
  workspace,
  others,
  setWorkspace,
  setOthers,
  onReceive,
  notify,
}: {
  connection: ConnectionState;
  fetcher: Fetch;
  workspace: Workspace;
  others: Project[];
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  setOthers: (change: (old: Project[]) => Project[]) => void;
  // Files of the open workspace changed under the editor.
  onReceive: () => void;
  notify: Notify;
}) {
  const [status, setStatus] = useState<SyncStatus>({ state: "off" });
  const [report, setReport] = useState<SyncReport>();
  const live = useRef({ workspace, others, onReceive, notify });
  live.current = { workspace, others, onReceive, notify };
  const start = useRef<() => void>(() => {});
  const stop = useRef<() => void>(() => {});
  const [round, setRound] = useState(0);
  // What the last successful sync saw, to tell whether something is unsent.
  const seen = useRef<{ workspace: Workspace; others: Project[] }>(undefined);

  const active = !!connection && turn === "ours";
  useEffect(() => {
    if (!connection || turn !== "ours") {
      setStatus({
        state: !connection
          ? "off"
          : turn === "waiting"
            ? "elsewhere"
            : "reload",
      });
      return;
    }
    const repository = new Repository(connection, fetcher);
    const abort = new AbortController();
    repository.withSignal(abort.signal);
    stop.current = () => abort.abort();
    let running = false,
      again = false,
      stopped = false,
      notBefore = 0;

    async function run(asked = false) {
      if (running) {
        again = true;
        return;
      }
      if (!asked && (stopped || Date.now() < notBefore)) return;
      running = true;
      stopped = false;
      setStatus({ state: "syncing" });
      const { workspace, others } = live.current;
      const all = [workspace, ...others.map((project) => project.workspace)];
      // A repository the user opened is saved there, with commits.
      // A stranger's code only goes to the user's account once they trust it.
      const synced = all.flatMap((w, i) =>
        w.repository || w.untrusted ? [] : [i],
      );
      try {
        const next = await sync(
          repository,
          synced.map((i) => all[i]),
          {
            isUntouched,
            update(position, change) {
              if (abort.signal.aborted) return;
              // Workspaces that arrived during this sync come after all others.
              const index =
                synced[position] ?? all.length + position - synced.length;
              if (index === 0) setWorkspace(change);
              else
                setOthers((old) =>
                  old.map((project, i) => {
                    if (i !== index - 1) return project;
                    const next = change(project.workspace);
                    return next === project.workspace
                      ? project
                      : { ...project, workspace: next };
                  }),
                );
            },
            add(workspaces) {
              if (abort.signal.aborted) return;
              setOthers((old) => {
                const known = new Set(old.map((p) => p.workspace.sync?.id));
                return [
                  ...old,
                  ...workspaces
                    .filter((w) => !known.has(w.sync?.id))
                    .map((workspace) => ({ workspace, versions: [] })),
                ];
              });
            },
          },
        );
        if (abort.signal.aborted) return;
        seen.current = { workspace, others };
        setStatus({ state: "synced", at: Date.now() });
        // Keep earlier conflicts listed until the user has dealt with them.
        setReport((old) => ({
          ...next,
          conflicts: [...(old?.conflicts ?? []), ...next.conflicts],
        }));
        if (
          next.received.length ||
          next.conflicts.length ||
          next.renamedFiles.length
        )
          live.current.onReceive();
        const message = summary(next);
        if (message) live.current.notify(message);
      } catch (error) {
        if (abort.signal.aborted) return;
        const failure = error instanceof GitHubError ? error.failure : "other";
        // Trying again can't fix these. The user has to act first.
        stopped = ["key", "permission", "missing", "public"].includes(failure);
        if (failure === "limit") notBefore = Date.now() + limitPause;
        const message = error instanceof Error ? error.message : String(error);
        setStatus({
          state: failure === "offline" ? "offline" : "failed",
          message,
        });
        if (stopped)
          live.current.notify(
            t("Sync stopped · {message}", { message }),
            "error",
          );
      } finally {
        running = false;
        if (again && !abort.signal.aborted) {
          again = false;
          // Let React apply what this sync changed before reading it again.
          setTimeout(() => void run());
        }
      }
    }
    start.current = () => void run(true);
    const onVisibility = () => {
      const { workspace, others } = live.current;
      const unsent =
        seen.current?.workspace !== workspace || seen.current.others !== others;
      if (document.visibilityState === "visible" || unsent) void run();
    };
    const onOnline = () => void run();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void run();
    }, interval);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    void run();
    return () => {
      abort.abort();
      clearInterval(timer);
      start.current = () => {};
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [connection, turn, fetcher, round]);

  const automatic = useRef<() => void>(() => {});
  automatic.current = () => {
    if (status.state !== "failed") start.current();
  };
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => automatic.current(), pause);
    return () => clearTimeout(timer);
  }, [active, workspace, others]);

  return {
    status,
    report,
    connection,
    syncNow: () => start.current(),
    // Call before adding or removing a workspace: a running sync knows them by
    // their position. It stops at once, which is safe, and starts over.
    restart() {
      stop.current();
      setRound((old) => old + 1);
    },
    async connect(token: string, repository: string) {
      const remembered = await change(
        await connect(token, repository, fetcher),
      );
      if (!remembered)
        notify(
          t("This browser can't remember this. Connect again next time."),
          "error",
        );
    },
    usesSignIn: connection?.token === signedInKey,
    // Signing out would leave a connection that can only fail.
    async stopUsingSignIn() {
      if (connection?.token !== signedInKey) return;
      setReport(undefined);
      await change();
    },
    async disconnect() {
      setReport(undefined);
      if (!(await change()))
        notify(
          t("The key could not be removed. Clear this site's data."),
          "error",
        );
    },
  };
}
export type Sync = ReturnType<typeof useSync>;

function summary(report: SyncReport) {
  const { conflicts, added, received, renamed, renamedFiles } = report;
  if (conflicts.length === 1)
    return t("Changed on two devices: {path}. GitHub's version is in {copy}.", {
      path: conflicts[0].path,
      copy: conflicts[0].copy,
    });
  if (conflicts.length)
    return plural(
      conflicts.length,
      "{count} file changed on two devices. Both versions were kept.",
      "{count} files changed on two devices. Both versions were kept.",
    );
  if (added.length)
    return t("Received {workspaces}. Open File → Switch workspace.", {
      workspaces:
        added.length === 1
          ? added[0]
          : plural(added.length, "{count} workspace", "{count} workspaces"),
    });
  if (renamed.length)
    return t("Renamed this workspace to {to}. GitHub already had {from}.", {
      to: renamed[0].to,
      from: renamed[0].from,
    });
  if (renamedFiles.length)
    return t("Renamed {from} to {to}. The name was already in use.", {
      from: renamedFiles[0].from,
      to: renamedFiles[0].to,
    });
  if (received.length)
    return t("Received {files} from GitHub", {
      files:
        received.length === 1
          ? received[0]
          : plural(received.length, "{count} file", "{count} files"),
    });
}
