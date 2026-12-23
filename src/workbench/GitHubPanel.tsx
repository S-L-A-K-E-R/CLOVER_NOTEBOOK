import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  FolderGit2,
  LoaderCircle,
  MoreHorizontal,
  RefreshCw,
} from "lucide-react";
import type { Workspace } from "../model";
import { basename, dirname } from "../paths";
import type { Account } from "../sync/github";
import { listChanges } from "../repositories/commit";
import { readLink } from "../repositories/link";
import { IconButton } from "../ui/common";
import { Rearrange } from "../ui/Rearrange";
import "./repository.css";
import { ConnectedAs } from "./GitHubAccount";
import { SignInButton } from "./SignIn";
import type { RepositoryState } from "./useRepository";
import type { RepositoryKeys } from "./useRepositoryKeys";
import type { RepositoryList } from "./useRepositoryList";
import type { SignInState } from "./useSignIn";
import type { Notify } from "../notice";

const manageKeys = "https://github.com/settings/personal-access-tokens";

// The user's repositories: first those that are in Clover, then the others on
// GitHub. Only the ones the user opens are downloaded.
export function GitHubPanel({
  keys,
  account,
  signIn,
  signOut,
  repository: r,
  list,
  busy,
  notify,
  addKey,
  showFiles,
  menu,
}: {
  keys: RepositoryKeys;
  // Unknown until GitHub has answered.
  account?: Account;
  signIn: SignInState;
  signOut: () => Promise<void>;
  repository: RepositoryState;
  list: RepositoryList;
  // While a program runs, the workspace can't be switched.
  busy: boolean;
  notify: Notify;
  addKey: () => void;
  showFiles: () => void;
  menu: (e: MouseEvent, workspace: Workspace) => void;
}) {
  const [filter, setFilter] = useState("");
  const { load } = list;
  const stop = useRef(() => {});
  const reload = () => {
    stop.current();
    stop.current = load();
  };
  useEffect(() => {
    reload();
    return () => stop.current();
  }, [load]);
  const uncommitted = useUncommitted(r.workspaces);

  const connected = keys.all.length > 0;
  const link = readLink(filter);
  const wanted = (link?.path ?? filter.trim()).toLowerCase();
  const matches = (path: string) => path.toLowerCase().includes(wanted);
  const inClover = new Set(r.workspaces.map((w) => w.repository!.id));
  const opened = r.workspaces.filter((w) => matches(w.repository!.path));
  const others = (list.found ?? []).filter(
    ({ repository, path }) => !inClover.has(repository) && matches(path),
  );
  // Any public repository, or one that GitHub leaves out of the list.
  const offerLink =
    link &&
    ![...opened.map((w) => w.repository!), ...others].some(
      ({ path }) => path.toLowerCase() === wanted,
    );
  const blocked = busy || !!r.opening;
  const show = (w: Workspace) => (w === r.current ? showFiles() : r.show(w));

  return (
    <div className="github-panel">
      <div className="github-top">
        {account && <ConnectedAs account={account} />}
        {!connected && (
          <>
            <p>
              Paste the link of any public repository to edit and run it here.
              To see your own repositories and commit, connect your GitHub
              account.
            </p>
            <div className="github-connect">
              {signIn.available && (
                <SignInButton signIn={signIn} place="open-repository" />
              )}
              <button className="border" onClick={addKey}>
                {signIn.available ? "Use a key" : "Add a key"}
              </button>
            </div>
          </>
        )}
        <input
          id="find-repository"
          aria-label="Find a repository"
          placeholder={
            connected
              ? "Find, or paste a link"
              : "https://github.com/owner/name"
          }
          autoCapitalize="none"
          spellCheck={false}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || blocked) return;
            if (offerLink) void r.open(link.path);
            else if (opened.length + others.length !== 1) return;
            else if (opened.length) show(opened[0]);
            else void r.open(others[0].path);
          }}
        />
        {busy && <p>Finish or stop the current run to open another one.</p>}
        {r.opening && (
          <div className="github-opening" role="status">
            <LoaderCircle className="spin" />
            <span>
              Opening {r.opening.path}
              {r.opening.total > 0 &&
                ` · ${r.opening.done} of ${r.opening.total} files`}
            </span>
            <button onClick={r.cancelOpening}>Cancel</button>
          </div>
        )}
        {[r.openError, list.error].map(
          (error) =>
            error && (
              <p className="error" role="alert" key={error}>
                {error}
              </p>
            ),
        )}
      </div>

      <div className="github-lists">
        {offerLink && (
          <div className="file-row">
            <button
              className="file-name"
              disabled={blocked}
              onClick={() => void r.open(link.path)}
            >
              <FolderGit2 />
              <span>
                Open {link.path}
                {link.hasBranch && <small>Default branch</small>}
              </span>
            </button>
          </div>
        )}
        {opened.length > 0 && (
          <section aria-labelledby="github-opened">
            <h3 id="github-opened">In Clover</h3>
            <Rearrange order={opened.map((w) => w.name).join("\n")}>
              {opened.map((w) => {
                const { path } = w.repository!;
                const count = uncommitted.get(w) ?? 0;
                const current = w === r.current;
                return (
                  <div
                    key={w.name}
                    data-item={w.name}
                    className={current ? "file-row current" : "file-row"}
                    onContextMenu={(e) => menu(e, w)}
                  >
                    <button
                      className="file-name"
                      title={path}
                      aria-current={current || undefined}
                      disabled={blocked && !current}
                      onClick={() => show(w)}
                    >
                      <FolderGit2 />
                      <span>
                        {w.name}
                        <small>
                          {dirname(path)}
                          {count > 0 && (
                            <>
                              {" · "}
                              <b title="Changes to commit">
                                {count === 1 ? "1 change" : `${count} changes`}
                              </b>
                            </>
                          )}
                        </small>
                      </span>
                    </button>
                    <IconButton
                      label={"Options for " + w.name}
                      textLabel="More"
                      onClick={(e) => menu(e, w)}
                    >
                      <MoreHorizontal />
                    </IconButton>
                  </div>
                );
              })}
            </Rearrange>
          </section>
        )}
        {connected && (
          <section aria-labelledby="github-others">
            <header>
              <h3 id="github-others">On GitHub</h3>
              <IconButton
                label="Refresh list"
                textLabel="Refresh"
                disabled={list.loading}
                onClick={reload}
              >
                <RefreshCw className={list.loading ? "spin" : undefined} />
              </IconButton>
            </header>
            {others.map(({ repository, path, isPrivate }) => (
              <div className="file-row" key={repository}>
                <button
                  className="file-name"
                  title={`Open ${path}`}
                  disabled={blocked}
                  onClick={() => void r.open(path)}
                >
                  <FolderGit2 />
                  <span>
                    {basename(path)}
                    <small>
                      {dirname(path)} · {isPrivate ? "Private" : "Public"}
                    </small>
                  </span>
                </button>
              </div>
            ))}
            {!list.found ? (
              <p role="status">Loading your repositories…</p>
            ) : (
              !others.length &&
              !list.error && (
                <p>
                  {filter
                    ? "No other repository found. Paste its link, or type owner/name."
                    : list.found.length
                      ? "All your repositories are in Clover."
                      : signIn.signedIn
                        ? "Choose on GitHub which repositories Clover can use. GitHub brings you back here."
                        : "This key opens no repository yet. Add some to it on GitHub."}
                </p>
              )
            )}
          </section>
        )}
      </div>

      {connected && (
        <div className="github-account">
          <p>
            A repository is missing, or you can’t commit to it?{" "}
            {signIn.signedIn ? (
              "Let Clover use it on GitHub."
            ) : (
              <>
                <a href={manageKeys} target="_blank" rel="noreferrer">
                  Add it to your key on GitHub
                </a>
                , or add another key.
              </>
            )}
          </p>
          <div>
            {signIn.signedIn ? (
              <>
                <button
                  className={
                    list.found && !list.found.length ? "primary" : "border"
                  }
                  onClick={() => signIn.chooseRepositories("open-repository")}
                >
                  Choose repositories
                </button>
                <button onClick={() => void signOut()}>Sign out</button>
              </>
            ) : (
              <>
                {signIn.available && (
                  <SignInButton signIn={signIn} place="open-repository" />
                )}
                <button className="border" onClick={addKey}>
                  Add another key
                </button>
              </>
            )}
            {keys.hasOwn && (
              <button
                onClick={async () => {
                  if (!(await keys.forget()))
                    notify(
                      "The keys could not be removed. Clear this site's data.",
                      "error",
                    );
                }}
              >
                Remove keys
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// How many changes each workspace has that are not on GitHub.
function useUncommitted(workspaces: Workspace[]) {
  const [counts, setCounts] = useState(new Map<Workspace, number>());
  useEffect(() => {
    let current = true;
    void Promise.all(
      workspaces.map(async (w) => {
        const changes = await listChanges(w, w.repository!).catch(() => []);
        return [w, changes.length] as const;
      }),
    ).then((next) => current && setCounts(new Map(next)));
    return () => {
      current = false;
    };
  }, [workspaces]);
  return counts;
}
