import { useState } from "react";
import { Modal } from "../ui/common";
import "./sync.css";
import type { Sync, SyncStatus } from "./useSync";

const newKey =
  "https://github.com/settings/personal-access-tokens/new?" +
  new URLSearchParams({
    name: "Clover",
    description: "Lets Clover save my workspaces as secret Gists",
    gists: "write",
    expires_in: "366",
  });

export function SyncDialog({ sync, close }: { sync: Sync; close: () => void }) {
  return (
    <Modal title="Sync with GitHub" close={close}>
      {sync.connection ? <Connected sync={sync} /> : <Connect sync={sync} />}
    </Modal>
  );
}

function Connect({ sync }: { sync: Sync }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <p>
        Open your workspaces on any device. Each one is saved as a secret Gist
        on your own GitHub account.
      </p>
      <ol className="sync-steps">
        <li>
          <a href={newKey} target="_blank" rel="noreferrer">
            Create a key on GitHub
          </a>
          . Everything is filled in: choose <b>Generate token</b> and copy it.
        </li>
        <li>
          Paste it below. Let your password manager save it, and your other
          devices can fill it in.
        </li>
      </ol>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await sync.connect(key.trim());
          } catch (problem) {
            setError(
              problem instanceof Error ? problem.message : String(problem),
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {/* Password managers look for an account name to save the key under. */}
        <input
          type="text"
          name="username"
          autoComplete="username"
          value="Clover sync"
          readOnly
          style={{ display: "none" }}
        />
        <label>
          Key
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="github_pat_…"
            required
            data-focus
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </label>
        <p className="muted">
          The key stays in this browser and is sent only to GitHub. A secret
          Gist is not listed publicly, but anyone who gets its link can read it.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="primary" disabled={busy}>
            {busy ? "Connecting…" : "Connect"}
          </button>
        </div>
      </form>
    </>
  );
}

function Connected({ sync }: { sync: Sync }) {
  const { connection, status, report } = sync;
  return (
    <>
      <p>
        Your workspaces are saved as{" "}
        <a
          href={`https://gist.github.com/${connection!.login}/secret`}
          target="_blank"
          rel="noreferrer"
        >
          secret Gists
        </a>{" "}
        of <b>{connection!.login}</b>.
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
          <p>Clover can’t open these, so they stay on GitHub as they are.</p>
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
