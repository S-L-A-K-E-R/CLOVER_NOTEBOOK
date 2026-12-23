import { useEffect, useState } from "react";
import { withKeys } from "../repositories/keys";
import { err } from "../runtime/protocol";
import {
  createRepository,
  GitHubError,
  listOrganizations,
  repositoryName,
  type Fetch,
  type NewRepository,
  type RepositoryInfo,
} from "../sync/github";
import { Modal } from "../ui/common";
import { AdvancedOptions } from "./AdvancedOptions";

const acceptPermission = "https://github.com/settings/installations";

function freeName(taken: string[]) {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = n === 1 ? "my-project" : `my-project-${n}`;
    if (!used.has(name)) return name;
  }
}

// Every field has a value already, so one click is enough.
export function NewRepositoryDialog({
  keys,
  signedIn,
  login,
  taken,
  fetcher,
  onCreate,
  close,
}: {
  keys: string[];
  signedIn: boolean;
  login?: string;
  // Names the user's repositories already have.
  taken: string[];
  fetcher: Fetch;
  onCreate: (repository: RepositoryInfo) => void;
  close: () => void;
}) {
  const [typed, setTyped] = useState(() => freeName(taken));
  const [description, setDescription] = useState("");
  const [isPrivate, setPrivate] = useState(true);
  const [organization, setOrganization] = useState("");
  const [organizations, setOrganizations] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<{ text: string; refused: boolean }>();
  useEffect(() => {
    if (!signedIn) return;
    const abort = new AbortController();
    listOrganizations(fetcher, abort.signal).then(
      (found) => !abort.signal.aborted && setOrganizations(found),
      // The user's own account remains.
      () => {},
    );
    return () => abort.abort();
  }, [signedIn, fetcher]);

  const name = repositoryName(typed);
  const wanted: NewRepository = {
    name,
    description: description.trim(),
    isPrivate,
    organization: organization || undefined,
  };
  const onGitHub =
    "https://github.com/new?" +
    new URLSearchParams({
      owner: organization || "@me",
      name,
      description: wanted.description,
      visibility: isPrivate ? "private" : "public",
    });
  async function create() {
    setCreating(true);
    setError(undefined);
    try {
      const created = await withKeys(keys, (key) =>
        createRepository(key, wanted, fetcher),
      );
      close();
      onCreate(created);
    } catch (problem) {
      setError({
        text: err(problem),
        refused:
          problem instanceof GitHubError && problem.failure === "permission",
      });
      setCreating(false);
    }
  }

  return (
    <Modal title="New repository" close={close}>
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
            maxLength={100}
            value={typed}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTyped(e.target.value)}
          />
          {name !== typed.trim() && name && <small>Created as {name}</small>}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setPrivate(e.target.checked)}
          />
          <span>
            Private
            <small>
              {isPrivate
                ? "Only you and people you choose can see it."
                : "Everyone can see it."}
            </small>
          </span>
        </label>
        <AdvancedOptions>
          <label>
            Description
            <input
              value={description}
              maxLength={350}
              placeholder="Optional"
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          {organizations.length > 0 && (
            <label>
              Owner
              <select
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
              >
                <option value="">{login ?? "Your account"}</option>
                {organizations.map((owner) => (
                  <option key={owner}>{owner}</option>
                ))}
              </select>
            </label>
          )}
        </AdvancedOptions>
        {error && (
          <p className="error" role="alert">
            {error.text}{" "}
            {error.refused && (
              <>
                {signedIn && (
                  <>
                    <a href={acceptPermission} target="_blank" rel="noreferrer">
                      Accept the new permission
                    </a>{" "}
                    and try again, or{" "}
                  </>
                )}
                <a href={onGitHub} target="_blank" rel="noreferrer">
                  {signedIn ? "create it on GitHub" : "Create it on GitHub"}
                </a>{" "}
                with a README.
              </>
            )}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={creating || !name || /^\.+$/.test(name)}
          >
            {creating ? "Creating…" : "Create and open"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
