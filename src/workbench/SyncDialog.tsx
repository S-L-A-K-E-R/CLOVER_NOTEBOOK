import { useState } from "react";
import { Modal } from "../ui/common";
import "./sync.css";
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

export function SyncDialog({ sync, close }: { sync: Sync; close: () => void }) {
  return (
    <Modal
      title="Sync with GitHub"
      close={close}
      page={sync.connection ? 1 : 0}
    >
      {sync.connection ? <Connected sync={sync} /> : <Connect sync={sync} />}
    </Modal>
  );
}

function Connect({ sync }: { sync: Sync }) {
  const [repository, setRepository] = useState("clover-workspaces");
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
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
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await sync.connect(key.trim(), repository);
          } catch (problem) {
            setError(
              problem instanceof Error ? problem.message : String(problem),
            );
          } finally {
            setBusy(false);
          }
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
          The key is stored in this browser and sent only to GitHub. On a shared
          computer, disconnect when you finish.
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
