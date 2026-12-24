import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { withKeys } from "../repositories/keys";
import { err } from "../runtime/protocol";
import {
  createRepository,
  GitHubError,
  listGitignores,
  listLicenses,
  listOrganizations,
  repositoryName,
  type Fetch,
  type License,
  type NewRepository,
  type RepositoryInfo,
} from "../sync/github";
import { Modal } from "../ui/common";
import { AdvancedOptions } from "./AdvancedOptions";
import { rich } from "../i18n/rich";
import { t } from "../i18n/translate";

// Enough to choose from if GitHub's own lists can't be loaded.
const commonGitignores = ["C", "C++", "CMake"];
const commonLicenses: License[] = [
  { key: "mit", name: "MIT License" },
  { key: "apache-2.0", name: "Apache License 2.0" },
  { key: "gpl-3.0", name: "GNU General Public License v3.0" },
];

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
  onGoToGitHub,
  close,
}: {
  keys: string[];
  signedIn: boolean;
  login?: string;
  // Names the user's repositories already have.
  taken: string[];
  fetcher: Fetch;
  onCreate: (repository: RepositoryInfo) => void;
  // The user creates it on github.com instead.
  onGoToGitHub: () => void;
  close: () => void;
}) {
  const [typed, setTyped] = useState(() => freeName(taken));
  const [description, setDescription] = useState("");
  const [isPrivate, setPrivate] = useState(true);
  const [organization, setOrganization] = useState("");
  const [organizations, setOrganizations] = useState<string[]>([]);
  const [readme, setReadme] = useState(true);
  const [gitignore, setGitignore] = useState("");
  const [gitignores, setGitignores] = useState(commonGitignores);
  const [license, setLicense] = useState("");
  const [licenses, setLicenses] = useState(commonLicenses);
  const [hash, setHash] = useState<NewRepository["hash"]>("sha1");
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
  const allKeys = keys.join("\n");
  useEffect(() => {
    const abort = new AbortController();
    const load = <T,>(
      list: (key: string, fetcher: Fetch, signal: AbortSignal) => Promise<T[]>,
      show: (found: T[]) => void,
    ) =>
      withKeys(allKeys.split("\n"), (key) =>
        list(key, fetcher, abort.signal),
      ).then(
        (found) => !abort.signal.aborted && found.length && show(found),
        // The common ones remain.
        () => {},
      );
    void load(listGitignores, setGitignores);
    void load(listLicenses, setLicenses);
    return () => abort.abort();
  }, [allKeys, fetcher]);

  const name = repositoryName(typed);
  const wanted: NewRepository = {
    name,
    description: description.trim(),
    isPrivate,
    organization: organization || undefined,
    readme,
    gitignore: gitignore || undefined,
    license: license || undefined,
    hash,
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
    <Modal title={t("New repository")} close={close}>
      <form
        className="new-repository"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <label>
          {t("Name")}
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
          {name !== typed.trim() && name && (
            <small>{t("Created as {name}", { name })}</small>
          )}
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
            {t("Description")}
            <input
              value={description}
              maxLength={350}
              placeholder={t("Optional")}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="option-pairs">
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
            <label>
              {rich(
                "Hash<select><option>SHA-1 (works everywhere)</option><option2>SHA-256 (newer, in preview)</option2></select>",
                {
                  option: (text) => <option value="sha1">{text}</option>,
                  option2: (text) => <option value="sha256">{text}</option>,
                  select: (text) => (
                    <select
                      value={hash}
                      title="How Git identifies commits. It can't change later."
                      onChange={(e) =>
                        setHash(e.target.value as NewRepository["hash"])
                      }
                    >
                      {text}
                    </select>
                  ),
                },
              )}
            </label>
            <label>
              .gitignore
              <select
                value={gitignore}
                title="Files that Git leaves out, such as compiled ones"
                onChange={(e) => setGitignore(e.target.value)}
              >
                <option value="">None</option>
                <optgroup label="For C">
                  {commonGitignores.map((template) => (
                    <option key={template}>{template}</option>
                  ))}
                </optgroup>
                {gitignores.length > commonGitignores.length && (
                  <optgroup label="Others">
                    {gitignores
                      .filter(
                        (template) => !commonGitignores.includes(template),
                      )
                      .map((template) => (
                        <option key={template}>{template}</option>
                      ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label>
              {rich("License<select><option>None</option>{value}</select>", {
                option: (text) => <option value="">{text}</option>,
                value: licenses.map(({ key, name }) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                )),
                select: (text) => (
                  <select
                    value={license}
                    title="What others may do with your code"
                    onChange={(e) => setLicense(e.target.value)}
                  >
                    {text}
                  </select>
                ),
              })}
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={readme}
              onChange={(e) => setReadme(e.target.checked)}
            />
            <span>
              {rich(
                "Add a README<small>A page that describes your project.</small>",
              )}
            </span>
          </label>
        </AdvancedOptions>
        {error && (
          <p className="error" role="alert">
            {error.text}{" "}
            {error.refused && (
              <>
                {signedIn && (
                  <>
                    {rich(
                      "<link>Accept the new permission</link> and try again, or create",
                      {
                        link: (text) => (
                          <a
                            href={acceptPermission}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {text}
                          </a>
                        ),
                      },
                    )}
                  </>
                )}
                {!signedIn && t("Create ")}
                {t("it on GitHub with the link below.")}
              </>
            )}
          </p>
        )}
        <p className="on-github">
          {rich(
            "Need a template or more settings? <link>Create it on GitHub{icon}</link>",
            {
              icon: <ExternalLink />,
              link: (text) => (
                <a
                  href={onGitHub}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => {
                    close();
                    onGoToGitHub();
                  }}
                >
                  {text}
                </a>
              ),
            },
          )}
        </p>
        <div className="actions">
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button
            className="primary"
            disabled={creating || !name || /^\.+$/.test(name)}
          >
            {creating ? t("Creating…") : t("Create and open")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
