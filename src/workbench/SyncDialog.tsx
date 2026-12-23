import { useState } from "react";
import { Modal } from "../ui/common";
import { err } from "../runtime/protocol";
import { signedInKey } from "../sync/github";
import { KeyField } from "./KeyField";
import { SignInButton, SignInPage } from "./SignIn";
import "./sync.css";
import type { SignInState } from "./useSignIn";
import type { Sync, SyncStatus } from "./useSync";

const newRepository =
  "https://github.com/new?" +
  new URLSearchParams({
    name: "clover-workspaces",
    description: "My Clover workspaces",
    visibility: "private",
  });
const newKey =
  "https://github.com/settings/personal-access-tokens/new?" +
  new URLSearchParams({
    name: "Clover",
    description: "Lets Clover save my workspaces to one repository",
    contents: "write",
    expires_in: "366",
  });

type Props = { sync: Sync; signIn: SignInState };

export function SyncDialog({ close, ...p }: Props & { close: () => void }) {
  const { sync, signIn } = p;
  const [useKey, setUseKey] = useState(false);
  const page = sync.connection
    ? "connected"
    : useKey || !signIn.available
      ? "key"
      : signIn.signedIn
        ? "repository"
        : "sign-in";
  return (
    <Modal
      title="Sync with GitHub"
      close={close}
      page={["sign-in", "repository", "key", "connected"].indexOf(page)}
    >
      {page === "connected" && <Connected {...p} />}
      {page === "repository" && <ConnectSignedIn {...p} />}
      {page === "key" && (
        <ConnectWithKey
          sync={sync}
          back={signIn.available ? () => setUseKey(false) : undefined}
        />
      )}
      {page === "sign-in" && (
        <SignInPage signIn={signIn} place="sync" useKey={() => setUseKey(true)}>
          Keep your code in a private repository on your own GitHub account, and
          open it on any device. All your workspaces are included.
        </SignInPage>
      )}
    </Modal>
  );
}

const defaultName = "clover-workspaces";

// Runs one attempt to connect, and says what went wrong.
function useConnect(sync: Sync) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return {
    error,
    busy,
    async connect(key: string, repository: string) {
      setBusy(true);
      setError("");
      try {
        await sync.connect(key, repository);
      } catch (problem) {
        setError(err(problem));
      } finally {
        setBusy(false);
      }
    },
  };
}

function ConnectSignedIn({ sync, signIn }: Props) {
  const [repository, setRepository] = useState(defaultName);
  const { error, busy, connect } = useConnect(sync);
  return (
    <>
      <p>
        You’re signed in. If you already sync another device, just choose{" "}
        <b>Connect</b>. Otherwise, do this once:
      </p>
      <ol className="sync-steps">
        <li>
          <a href={newRepository} target="_blank" rel="noreferrer">
            Create the repository
          </a>{" "}
          and keep it private.
        </li>
        <li>
          <button
            className="link"
            onClick={() => signIn.chooseRepositories("sync")}
          >
            Let Clover use it
          </button>
          . Choose <b>All repositories</b>, or only the ones you want. GitHub
          brings you back here.
        </li>
        <li>Connect.</li>
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void connect(signedInKey, repository);
        }}
      >
        <label>
          Repository
          <input
            autoCapitalize="none"
            spellCheck={false}
            required
            value={repository}
            onChange={(e) => setRepository(e.target.value)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={() => void signIn.signOut()}>
            Sign out
          </button>
          <button className="primary" data-focus disabled={busy}>
            {busy ? "Connecting…" : "Connect"}
          </button>
        </div>
      </form>
    </>
  );
}

function ConnectWithKey({ sync, back }: { sync: Sync; back?: () => void }) {
  const [repository, setRepository] = useState(defaultName);
  const [key, setKey] = useState("");
  const { error, busy, connect } = useConnect(sync);
  return (
    <>
      <p>
        Keep your code in a private repository on your own GitHub account, and
        open it on any device. All your workspaces are included.
      </p>
      <ol className="sync-steps">
        <li>
          <a href={newRepository} target="_blank" rel="noreferrer">
            Create the repository
          </a>{" "}
          and keep it private. Skip this if you already did it on another
          device.
        </li>
        <li>
          <a href={newKey} target="_blank" rel="noreferrer">
            Create a key
          </a>
          . Under <b>Repository access</b>, choose{" "}
          <b>Only select repositories</b> and pick that repository. GitHub shows
          the key once. Save it in your password manager to use it on your other
          devices.
        </li>
        <li>Paste the key here.</li>
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void connect(key.trim(), repository);
        }}
      >
        <label>
          Repository
          {/* Named like a sign-in form, so password managers can fill it. */}
          <input
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={repository}
            onChange={(e) => setRepository(e.target.value)}
          />
        </label>
        <KeyField value={key} change={setKey} />
        <p className="muted">
          The key is stored in this browser and sent only to GitHub. On a shared
          computer, disconnect when you finish.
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
          <button className="primary" disabled={busy}>
            {busy ? "Connecting…" : "Connect"}
          </button>
        </div>
      </form>
    </>
  );
}

function Connected({ sync, signIn }: Props) {
  const { connection, status, report } = sync;
  return (
    <>
      <p>
        Syncing with{" "}
        <a
          href={"https://github.com/" + connection!.path}
          target="_blank"
          rel="noreferrer"
        >
          {connection!.path}
        </a>
        .
      </p>
      <p
        role="status"
        className={status.state === "failed" ? "error" : undefined}
      >
        {explain(status)}
      </p>
      {!!report?.conflicts.length && (
        <>
          <p>
            These files changed on two devices. Both versions were kept. Copy
            what you need from GitHub’s version, then delete it.
          </p>
          <ul className="sync-files">
            {report.conflicts.map(({ path, copy }) => (
              <li key={copy}>
                {path} · GitHub’s version is <b>{copy}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      {!!report?.skipped.length && (
        <>
          <p>Clover can’t sync these, so they stay where they are.</p>
          <ul className="sync-files">
            {report.skipped.map((path) => (
              <li key={path}>{path}</li>
            ))}
          </ul>
        </>
      )}
      <p className="muted">
        Changes are sent a few seconds after you stop typing. Notebook outputs,
        History and settings stay on this device.
      </p>
      <div className="actions">
        <button onClick={() => void sync.disconnect()}>Disconnect</button>
        {sync.usesSignIn && !signIn.signedIn && signIn.available ? (
          <SignInButton signIn={signIn} place="sync" />
        ) : (
          <button
            className="primary"
            disabled={
              status.state === "syncing" ||
              status.state === "elsewhere" ||
              status.state === "reload"
            }
            onClick={sync.syncNow}
          >
            Sync now
          </button>
        )}
      </div>
    </>
  );
}

function explain(status: SyncStatus) {
  switch (status.state) {
    case "synced":
      return (
        "Up to date. Last checked at " +
        new Date(status.at).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }) +
        "."
      );
    case "syncing":
      return "Syncing…";
    case "offline":
      return "You’re offline. Your work is saved here and will be sent when the connection is back.";
    case "elsewhere":
      return "Another Clover tab is syncing. Close it, then reload this one.";
    case "reload":
      return "Another tab synced newer work. Reload this one to continue.";
    case "failed":
      return status.message;
    case "off":
      return "";
  }
}
