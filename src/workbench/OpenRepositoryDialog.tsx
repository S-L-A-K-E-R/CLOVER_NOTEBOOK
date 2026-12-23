import { useEffect, useRef, useState } from "react";
import { listAll } from "../repositories/keys";
import { readLink } from "../repositories/link";
import { err } from "../runtime/protocol";
import { listRepositories, type RepositoryInfo } from "../sync/github";
import { Modal } from "../ui/common";
import { KeyField } from "./KeyField";
import { SignInButton } from "./SignIn";
import "./repository.css";
import type { RepositoryState } from "./useRepository";
import type { RepositoryKeys } from "./useRepositoryKeys";
import type { SignInState } from "./useSignIn";
import type { Notify } from "../notice";

const newKey =
  "https://github.com/settings/personal-access-tokens/new?" +
  new URLSearchParams({
    name: "Clover repositories",
    description: "Lets Clover open my repositories and commit to them",
    contents: "write",
    expires_in: "366",
  });

type Props = {
  keys: RepositoryKeys;
  signIn: SignInState;
  signOut: () => Promise<void>;
  repository: RepositoryState;
  busy: boolean;
  notify: Notify;
  close: () => void;
};

export function OpenRepositoryDialog(p: Props) {
  const [adding, setAdding] = useState(false);
  return (
    <Modal title="Open GitHub repository" close={p.close} page={adding ? 1 : 0}>
      {adding ? (
        <AddKey keys={p.keys} notify={p.notify} done={() => setAdding(false)} />
      ) : (
        <Choose {...p} addKey={() => setAdding(true)} />
      )}
    </Modal>
  );
}

function AddKey({
  keys,
  notify,
  done,
}: {
  keys: RepositoryKeys;
  notify: Props["notify"];
  done: () => void;
}) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  return (
    <>
      <p>
        A key lets Clover open your own repositories and commit your changes.
      </p>
      <ol className="sync-steps">
        <li>
          <a href={newKey} target="_blank" rel="noreferrer">
            Create a key
          </a>
          . If the repository belongs to an organization, choose it under{" "}
          <b>Resource owner</b>.
        </li>
        <li>
          Under <b>Repository access</b>, choose <b>Only select repositories</b>{" "}
          and pick those you want to edit.
        </li>
        <li>Paste the key here.</li>
      </ol>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setChecking(true);
          setError("");
          try {
            await listRepositories(key.trim());
            if (!(await keys.add(key.trim())))
              notify(
                "This browser can't remember the key. Add it again next time.",
                "error",
              );
            done();
          } catch (problem) {
            setError(err(problem));
            setChecking(false);
          }
        }}
      >
        <KeyField value={key} change={setKey} />
        <p className="muted">
          The key is stored in this browser and sent only to GitHub. On a shared
          computer, remove it when you finish.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={done}>
            Back
          </button>
          <button className="primary" disabled={checking}>
            {checking ? "Checking…" : "Add key"}
          </button>
        </div>
      </form>
    </>
  );
}

function Choose({
  keys,
  signIn,
  signOut,
  repository,
  busy,
  notify,
  close,
  addKey,
}: Props & { addKey: () => void }) {
  const [found, setFound] = useState<RepositoryInfo[]>();
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState("");
  const [progress, setProgress] = useState<string>();
  const stop = useRef(new AbortController());
  const allKeys = keys.all.join("\n");
  useEffect(() => {
    // Closing the window stops the download.
    const abort = new AbortController();
    stop.current = abort;
    if (!allKeys) {
      setFound([]);
      return () => abort.abort();
    }
    listAll(allKeys.split("\n"), signIn.fetcher, abort.signal).then(
      setFound,
      (problem) => {
        if (abort.signal.aborted) return;
        setFound([]);
        setError(err(problem));
      },
    );
    return () => abort.abort();
  }, [allKeys, signIn.fetcher]);

  async function open(path: string) {
    setChosen("");
    setError("");
    setProgress(`Opening ${path}…`);
    const { signal } = stop.current;
    try {
      await repository.open(
        path,
        (done, total) =>
          setProgress(`Opening ${path} · ${done} of ${total} files`),
        signal,
      );
      close();
    } catch (problem) {
      if (signal.aborted) return;
      setError(err(problem));
      setProgress(undefined);
    }
  }

  if (progress)
    return (
      <>
        <p role="status">{progress}</p>
        <div className="actions">
          <button onClick={close}>Cancel</button>
        </div>
      </>
    );
  const copies = chosen ? repository.copiesOf(chosen) : [];
  if (copies.length)
    return (
      <>
        <p>
          {chosen} is already open as a workspace. Changes you have not
          committed are only in that workspace.
        </p>
        <div className="actions">
          <button onClick={() => setChosen("")}>Back</button>
          <button onClick={() => void open(chosen)}>Open a new copy</button>
          <button
            className="primary"
            data-focus
            onClick={() => {
              close();
              repository.show(copies[0]);
            }}
          >
            Go to {copies[0].name}
          </button>
        </div>
      </>
    );

  const choose = (path: string) =>
    repository.copiesOf(path).length ? setChosen(path) : void open(path);
  const connected = keys.all.length > 0;
  const link = readLink(filter);
  const wanted = (link?.path ?? filter.trim()).toLowerCase();
  const shown = (found ?? []).filter(({ path }) =>
    path.toLowerCase().includes(wanted),
  );
  // Any public repository, or one that GitHub leaves out of the list.
  const offerLink =
    link && !shown.some(({ path }) => path.toLowerCase() === wanted);
  return (
    <>
      {busy && <p>Finish or stop the current run first.</p>}
      {!connected && (
        <p>
          Paste the link of any public repository to edit and run it here. To
          open your own repositories and commit, connect your GitHub account.
        </p>
      )}
      <input
        aria-label="Find a repository"
        placeholder={
          connected ? "Find, or paste a link" : "https://github.com/owner/name"
        }
        autoCapitalize="none"
        spellCheck={false}
        data-focus
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || busy) return;
          if (offerLink) choose(link.path);
          else if (shown.length === 1) choose(shown[0].path);
        }}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!found && <p role="status">Loading your repositories…</p>}
      <div className="repository-list">
        {offerLink && (
          <button disabled={busy} onClick={() => choose(link.path)}>
            <span>Open {link.path}</span>
            {link.hasBranch && <small>Default branch</small>}
          </button>
        )}
        {shown.map(({ repository: id, path, isPrivate }) => (
          <button key={id} disabled={busy} onClick={() => choose(path)}>
            <span>{path}</span>
            <small>{isPrivate ? "Private" : "Public"}</small>
          </button>
        ))}
      </div>
      {found &&
        !error &&
        !shown.length &&
        !offerLink &&
        (connected || filter) && (
          <p>
            {signIn.signedIn && !found.length && !filter
              ? "Choose on GitHub which repositories Clover can use. GitHub brings you back here."
              : "No repository found. Paste its link, or type owner/name."}
          </p>
        )}
      {connected && (
        <p className="muted">
          A repository is missing, or you can’t commit to it?{" "}
          {signIn.signedIn ? (
            <>
              Choose <b>Choose repositories</b> to let Clover use it.
            </>
          ) : (
            <>
              <a
                href="https://github.com/settings/personal-access-tokens"
                target="_blank"
                rel="noreferrer"
              >
                Add it to your key on GitHub
              </a>
              , or add another key.
            </>
          )}
        </p>
      )}
      <div className="actions">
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
        {signIn.signedIn ? (
          <>
            <button onClick={() => void signOut()}>Sign out</button>
            <button
              className={found && !found.length ? "primary" : undefined}
              onClick={() => signIn.chooseRepositories("open-repository")}
            >
              Choose repositories
            </button>
          </>
        ) : (
          <>
            <button onClick={addKey}>
              {connected
                ? "Add another key"
                : signIn.available
                  ? "Use a key"
                  : "Add a key"}
            </button>
            {signIn.available && (
              <SignInButton signIn={signIn} place="open-repository" />
            )}
          </>
        )}
      </div>
    </>
  );
}
