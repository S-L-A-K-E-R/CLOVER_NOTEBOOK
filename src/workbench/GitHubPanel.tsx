import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  FolderGit2,
  ListChecks,
  MoreHorizontal,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { Workspace } from "../model";
import { basename, dirname } from "../paths";
import type { Account } from "../sync/github";
import { listChanges } from "../repositories/commit";
import { readLink } from "../repositories/link";
import { IconButton } from "../ui/common";
import { DownloadBar } from "../ui/DownloadBar";
import { Rearrange } from "../ui/Rearrange";
import "./repository.css";
import { AdvancedOptions } from "./AdvancedOptions";
import { ConnectedAs } from "./GitHubAccount";
import { SignInButton } from "./SignIn";
import type { RepositoryState } from "./useRepository";
import type { RepositoryKeys } from "./useRepositoryKeys";
import type { RepositoryList } from "./useRepositoryList";
import type { SignInState } from "./useSignIn";
import type { Notify } from "../notice";
import { rich } from "../i18n/rich";
import { plural, t } from "../i18n/translate";

const manageKeys = "https://github.com/settings/personal-access-tokens";

// The user's repositories: first those that are in Clover, then the others on
// GitHub. Only the ones the user opens are downloaded.
export function GitHubPanel({
  keys,
  account,
  signIn,
  accountMenu,
  signOut,
  newRepository,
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
  accountMenu: (e: MouseEvent) => void;
  signOut: () => Promise<void>;
  newRepository: () => void;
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
  const wanted = filter.trim().toLowerCase();
  const matches = (path: string) => path.toLowerCase().includes(wanted);
  const inClover = new Set(r.workspaces.map((w) => w.repository!.id));
  const opened = r.workspaces.filter((w) => matches(w.repository!.path));
  const others = (list.found ?? []).filter(
    ({ repository, path }) => !inClover.has(repository) && matches(path),
  );
  const blocked = busy || !!r.opening;
  const show = (w: Workspace) => (w === r.current ? showFiles() : r.show(w));

  return (
    <div className="github-panel">
      <div className="github-top">
        {account && (
          <div className="github-user">
            <ConnectedAs account={account} />
            <IconButton
              label={t("Account options")}
              textLabel={t("More")}
              onClick={accountMenu}
            >
              <MoreHorizontal />
            </IconButton>
          </div>
        )}
        {connected ? (
          <button
            className="border github-new"
            disabled={blocked}
            onClick={newRepository}
          >
            <Plus />
            {t("New repository")}
          </button>
        ) : (
          <>
            <p>
              {t("Connect GitHub to see your repositories and open them here.")}
            </p>
            <div className="github-connect">
              {signIn.available ? (
                <SignInButton signIn={signIn} place="open-repository" />
              ) : (
                <button className="primary" onClick={addKey}>
                  {t("Add a key")}
                </button>
              )}
            </div>
          </>
        )}
        {(connected || r.workspaces.length > 0) && (
          <input
            id="find-repository"
            aria-label={t("Find a repository")}
            placeholder={t("Find a repository")}
            autoCapitalize="none"
            spellCheck={false}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || blocked) return;
              if (opened.length + others.length !== 1) return;
              if (opened.length) show(opened[0]);
              else void r.open(others[0].path);
            }}
          />
        )}
        {busy && (
          <p>{t("Finish or stop the current run to open another one.")}</p>
        )}
        {r.opening && (
          <div className="github-opening">
            <div>
              <span role="status">
                {t("Opening {path}", { path: r.opening.path })}
              </span>
              <button onClick={r.cancelOpening}>{t("Cancel")}</button>
            </div>
            <DownloadBar done={r.opening.done} total={r.opening.total} />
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
        {opened.length > 0 && (
          <section aria-labelledby="github-opened">
            <h3 id="github-opened">{t("In Clover")}</h3>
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
                              <b title={t("Changes to commit")}>
                                {plural(
                                  count,
                                  "{count} change",
                                  "{count} changes",
                                )}
                              </b>
                            </>
                          )}
                        </small>
                      </span>
                    </button>
                    <IconButton
                      label={t("Options for {name}", { name: w.name })}
                      textLabel={t("More")}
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
              <h3 id="github-others">{t("On GitHub")}</h3>
              <IconButton
                label={t("Refresh list")}
                textLabel={t("Refresh")}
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
                  title={t("Open {path}", { path })}
                  disabled={blocked}
                  onClick={() => void r.open(path)}
                >
                  <FolderGit2 />
                  <span>
                    {basename(path)}
                    <small>
                      {dirname(path)} · {isPrivate ? t("Private") : t("Public")}
                    </small>
                  </span>
                </button>
              </div>
            ))}
            {!list.found ? (
              <p role="status">{t("Loading your repositories…")}</p>
            ) : (
              !others.length &&
              !list.error && (
                <p>
                  {filter
                    ? t("No other repository found.")
                    : list.found.length
                      ? t("All your repositories are in Clover.")
                      : signIn.signedIn
                        ? t(
                            "Choose on GitHub which repositories Clover can use. GitHub brings you back here.",
                          )
                        : t(
                            "This key opens no repository yet. Add some to it on GitHub.",
                          )}
                </p>
              )
            )}
            {signIn.signedIn && (
              <button
                className={
                  list.found && !list.found.length ? "primary" : "github-choose"
                }
                onClick={() => signIn.chooseRepositories("open-repository")}
              >
                <ListChecks />
                {t("Choose repositories")}
              </button>
            )}
          </section>
        )}
      </div>

      <div className="github-advanced">
        <AdvancedOptions>
          <OpenLink blocked={blocked} open={(path) => void r.open(path)} />
          {connected && !signIn.signedIn && (
            <p>
              {rich(
                "A repository is missing, or you can’t commit to it? <link>Add it to your key on GitHub</link>, or add another key.",
                {
                  link: (text) => (
                    <a href={manageKeys} target="_blank" rel="noreferrer">
                      {text}
                    </a>
                  ),
                },
              )}
            </p>
          )}
          <div className="github-connect">
            {connected && !signIn.signedIn && signIn.available && (
              <SignInButton signIn={signIn} place="open-repository" />
            )}
            {(connected || signIn.available) && (
              <button className="border" onClick={addKey}>
                {connected && !signIn.signedIn
                  ? t("Add another key")
                  : t("Use a key")}
              </button>
            )}
            {/* The menu of the account needs an answer from GitHub. */}
            {signIn.signedIn && !account && (
              <button onClick={() => void signOut()}>{t("Sign out")}</button>
            )}
            {keys.hasOwn && (
              <button
                onClick={async () => {
                  if (!(await keys.forget()))
                    notify(
                      t(
                        "The keys could not be removed. Clear this site's data.",
                      ),
                      "error",
                    );
                }}
              >
                {t("Remove keys")}
              </button>
            )}
          </div>
        </AdvancedOptions>
      </div>
    </div>
  );
}

// Opens any public repository, also without an account.
function OpenLink({
  blocked,
  open,
}: {
  blocked: boolean;
  open: (path: string) => void;
}) {
  const [text, setText] = useState("");
  const link = readLink(text);
  return (
    <form
      className="github-link"
      onSubmit={(e) => {
        e.preventDefault();
        if (link) open(link.path);
      }}
    >
      <label htmlFor="repository-link">
        {t("Open a public repository by link")}
      </label>
      <div>
        <input
          id="repository-link"
          placeholder={t("https://github.com/owner/name")}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="border" disabled={blocked || !link}>
          {t("Open")}
        </button>
      </div>
      {link?.hasBranch && <p>{t("Clover opens the default branch.")}</p>}
    </form>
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
