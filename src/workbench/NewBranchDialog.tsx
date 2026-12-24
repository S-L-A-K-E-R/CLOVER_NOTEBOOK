import { useState } from "react";
import { branchName } from "../repositories/branches";
import { err } from "../runtime/protocol";
import { Modal } from "../ui/common";
import type { RepositoryState } from "./useRepository";

function freeName(taken: string[]) {
  for (let n = 1; ; n++) {
    const name = n === 1 ? "my-branch" : `my-branch-${n}`;
    if (!taken.includes(name)) return name;
  }
}

// It has a name already, so one click is enough.
export function NewBranchDialog({
  repository: { opened, branches, changes },
  close,
}: {
  repository: RepositoryState;
  close: () => void;
}) {
  // It becomes the new branch before the window has closed.
  const [from] = useState(opened!.branch);
  const [typed, setTyped] = useState(() => freeName(branches.found ?? []));
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const name = branchName(typed);
  async function create() {
    setCreating(true);
    setError("");
    try {
      await branches.create(name);
      close();
    } catch (problem) {
      setError(err(problem));
      setCreating(false);
    }
  }
  return (
    <Modal title="New branch" close={close}>
      <form
        className="new-repository"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <label>
          Name
          <input
            data-focus
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
            value={typed}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTyped(e.target.value)}
          />
          {name !== typed.trim() && name && <small>Created as {name}</small>}
        </label>
        <p>
          It starts from <b>{from}</b> as you have it here, and is created on
          GitHub right away. From then on you commit to the new branch, and{" "}
          {from} stays as it is.
        </p>
        {changes.length > 0 && (
          <p>
            {changes.length === 1
              ? "Your uncommitted change comes along."
              : `Your ${changes.length} uncommitted changes come along.`}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={creating || !name}>
            {creating ? "Creating…" : "Create branch"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
