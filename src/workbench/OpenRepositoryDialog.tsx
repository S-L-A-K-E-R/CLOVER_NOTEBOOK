import { useEffect, useRef, useState } from "react";
import { listAll } from "../repositories/keys";
import { err } from "../runtime/protocol";
import { listRepositories, type RepositoryInfo } from "../sync/github";
import { Modal } from "../ui/common";
import { KeyField } from "./KeyField";
import { SignInButton, SignInPage } from "./SignIn";
import "./repository.css";
import type { RepositoryState } from "./useRepository";
import type { RepositoryKeys } from "./useRepositoryKeys";
import type { SignInState } from "./useSignIn";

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
  notify: (message: string) => void;
  close: () => void;
};

export function OpenRepositoryDialog(p: Props) {
  const [adding, setAdding] = useState(false);
  const offerSignIn = p.signIn.available && !adding;
  const page = !adding && p.keys.all.length ? 2 : offerSignIn ? 0 : 1;
  return (
    <Modal title="Open GitHub repository" close={p.close} page={page}>
      {page === 0 && (
        <SignInPage
          signIn={p.signIn}
          place="open-repository"
          useKey={() => setAdding(true)}
        >
          Open a repository as a workspace, edit it and commit your changes.
        </SignInPage>
      )}
      {page === 1 && (
        <AddKey
          keys={p.keys}
          notify={p.notify}
          done={() => setAdding(false)}
          back={
            p.keys.all.length || p.signIn.available
              ? () => setAdding(false)
              : undefined
          }
        />
      )}
      {page === 2 && <Choose {...p} addKey={() => setAdding(true)} />}
    </Modal>
  );
}

function AddKey({
  keys,
  notify,
  done,
  back,
}: {
  keys: RepositoryKeys;
  notify: Props["notify"];
  done: () => void;
  back?: () => void;
}) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  return (
    <>
      <p>
        Open a repository as a workspace, edit it and commit your changes.
        Clover needs a key for the repositories you choose.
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
          {back && (
            <button type="button" onClick={back}>
              Back
            </button>
          )}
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
  const wanted = filter.trim().replace(/^https:\/\/github\.com\//, "");
  const shown = (found ?? []).filter(({ path }) =>
    path.toLowerCase().includes(wanted.toLowerCase()),
  );
  // Another person's repository, or one that GitHub leaves out of the list.
  const typed = wanted.match(/^([\w.-]+\/[\w.-]+?)(\.git)?\/?$/)?.[1];
  const offerTyped =
    typed &&
    !shown.some(({ path }) => path.toLowerCase() === typed.toLowerCase());
  return (
    <>
      {busy && <p>Finish or stop the current run first.</p>}
      <input
        aria-label="Find a repository"
        placeholder="Find, or type owner/name"
        autoCapitalize="none"
        spellCheck={false}
        data-focus
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!found && <p role="status">Loading your repositories…</p>}
      <div className="repository-list">
        {offerTyped && (
          <button disabled={busy} onClick={() => choose(typed)}>
            <span>Open {typed}</span>
          </button>
        )}
        {shown.map(({ repository: id, path, isPrivate }) => (
          <button key={id} disabled={busy} onClick={() => choose(path)}>
            <span>{path}</span>
            <small>{isPrivate ? "Private" : "Public"}</small>
          </button>
        ))}
      </div>
      {found && !error && !shown.length && !offerTyped && (
        <p>
          {signIn.signedIn && !found.length
            ? "Choose on GitHub which repositories Clover can use. GitHub brings you back here."
            : "No repository found. Type its full name, such as owner/name."}
        </p>
      )}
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
      <div className="actions">
        {keys.hasOwn && (
          <button
            onClick={async () => {
              if (!(await keys.forget()))
                notify(
                  "The keys could not be removed. Clear this site's data.",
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
            <button onClick={addKey}>Add another key</button>
            {signIn.available && (
              <SignInButton signIn={signIn} place="open-repository" />
            )}
          </>
        )}
      </div>
    </>
  );
}
