import { useState } from "react";
import { err } from "../runtime/protocol";
import { listRepositories } from "../sync/github";
import { Modal } from "../ui/common";
import { KeyField } from "./KeyField";
import type { RepositoryKeys } from "./useRepositoryKeys";
import type { Notify } from "../notice";

const newKey =
  "https://github.com/settings/personal-access-tokens/new?" +
  new URLSearchParams({
    name: "Clover repositories",
    description: "Lets Clover open my repositories and commit to them",
    contents: "write",
    expires_in: "366",
  });

// For people who can't or don't want to sign in with GitHub.
export function AddKeyDialog({
  keys,
  notify,
  close,
}: {
  keys: RepositoryKeys;
  notify: Notify;
  close: () => void;
}) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  return (
    <Modal title="Add a GitHub key" close={close}>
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
            close();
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
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={checking}>
            {checking ? "Checking…" : "Add key"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
