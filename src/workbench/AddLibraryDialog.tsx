import { useEffect, useRef, useState } from "react";
import { ExternalLink, FileArchive, FolderOpen } from "lucide-react";
import { catalog } from "../catalog";
import { allFolders, type Workspace } from "../model";
import { isInside } from "../paths";
import { readLink } from "../repositories/link";
import { err } from "../runtime/protocol";
import type { Fetch } from "../sync/github";
import { Modal } from "../ui/common";
import { countOf } from "../ui/UserLibraries";
import {
  isHeader,
  libraryId,
  type LibraryOrigin,
  type UserLibrary,
} from "../userLibraries/library";
import { readLibrary, type Reading } from "../userLibraries/read";
import {
  fromFiles,
  fromGitHub,
  fromWorkspace,
  type Found,
} from "../userLibraries/sources";
import "./addLibrary.css";

const guide =
  "https://github.com/clover-notebook/website-ide/blob/main/docs/libraries.md";

// Folders that could be a library, without the ones inside them.
function libraryFolders(w: Workspace) {
  const headers = w.files.filter((file) => isHeader(file.name));
  return allFolders(w).filter((folder) =>
    headers.some((file) => isInside(file.name, folder)),
  );
}

// First where the library is, then what was found there.
export function AddLibraryDialog({
  workspace,
  libraries,
  update,
  keys,
  repositories,
  fetcher,
  add,
  startExample,
  close,
}: {
  workspace: Workspace;
  libraries: UserLibrary[];
  // The one to get again from GitHub.
  update?: UserLibrary;
  keys: string[];
  // Paths of the user's repositories on GitHub.
  repositories: string[];
  fetcher: Fetch;
  add: (library: UserLibrary) => void;
  startExample: () => void;
  close: () => void;
}) {
  const [link, setLink] = useState("");
  const [reading, setReading] = useState<Reading>();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const work = useRef<AbortController>(undefined);
  const folders = libraryFolders(workspace);
  const [folder, setFolder] = useState(folders[0]);

  async function look(
    message: string,
    find: (signal: AbortSignal) => Found | Promise<Found>,
  ) {
    work.current?.abort();
    const abort = (work.current = new AbortController());
    setError("");
    setBusy(message);
    try {
      const found = await find(abort.signal);
      if (abort.signal.aborted) return;
      const next = readLibrary(found.files, found.name, found.origin);
      setReading(next);
      setName(update?.name ?? next.library.name);
    } catch (problem) {
      if (!abort.signal.aborted) setError(err(problem));
    }
    if (!abort.signal.aborted) setBusy("");
  }
  const download = (origin: LibraryOrigin) =>
    look(`Getting ${origin.path} from GitHub…`, (signal) =>
      fromGitHub(origin, keys, fetcher, signal, (done, total) => {
        if (!signal.aborted && total)
          setBusy(`Getting ${origin.path} from GitHub… ${done} of ${total}`);
      }),
    );
  useEffect(() => {
    if (update?.origin) void download(update.origin);
    return () => work.current?.abort();
  }, []);
  const pick = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length) void look("Reading the files…", () => fromFiles(files));
  };

  const title = update ? `Update ${update.name}` : "Add a library";
  if (reading)
    return (
      <Modal title={title} close={close}>
        <Review
          reading={reading}
          name={name}
          setName={setName}
          libraries={libraries}
          back={update ? undefined : () => setReading(undefined)}
          add={(library) => {
            close();
            add(library);
          }}
          close={close}
        />
      </Modal>
    );
  return (
    <Modal title={title} close={close}>
      <div className="add-library">
        {!update && (
          <>
            <p>
              A library is a folder with one or more headers (<code>.h</code>)
              and usually C files. Clover Notebook compiles it once and links it
              into programs that include it.{" "}
              <a href={guide} target="_blank" rel="noreferrer">
                What a library needs
                <ExternalLink />
              </a>
            </p>
            <h3>From your computer</h3>
            <div className="add-library-row">
              <label className="button border">
                <FolderOpen />
                Choose a folder
                <input
                  type="file"
                  ref={(input) => {
                    // React does not know this attribute for TypeScript.
                    input?.setAttribute("webkitdirectory", "");
                  }}
                  onChange={(e) => pick(e.target)}
                />
              </label>
              <label className="button border">
                <FileArchive />
                Choose a ZIP or files
                <input type="file" multiple onChange={(e) => pick(e.target)} />
              </label>
            </div>
            <h3>From GitHub</h3>
            {repositories.length > 0 && (
              <select
                aria-label="Your repositories"
                value=""
                disabled={!!busy}
                onChange={(e) =>
                  void download({ path: e.target.value, folder: "" })
                }
              >
                <option value="" disabled>
                  Choose one of your repositories
                </option>
                {repositories.map((path) => (
                  <option key={path}>{path}</option>
                ))}
              </select>
            )}
            <form
              className="add-library-row"
              onSubmit={(e) => {
                e.preventDefault();
                const origin = readLink(link);
                if (!origin)
                  return setError(
                    "Enter a repository such as DaveGamble/cJSON, or its link on GitHub.",
                  );
                const { path, branch, folder } = origin;
                void download({ path, branch, folder });
              }}
            >
              <input
                aria-label="Repository or link"
                placeholder="owner/name, or a link to a repository or folder"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                value={link}
                onChange={(e) => setLink(e.target.value)}
              />
              <button className="border" disabled={!link.trim() || !!busy}>
                Get
              </button>
            </form>
            {folder && (
              <>
                <h3>From this workspace</h3>
                <form
                  className="add-library-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void look("Reading the files…", () =>
                      fromWorkspace(workspace.files, folder),
                    );
                  }}
                >
                  <select
                    aria-label="Folder of this workspace"
                    value={folder}
                    onChange={(e) => setFolder(e.target.value)}
                  >
                    {folders.map((path) => (
                      <option key={path}>{path}</option>
                    ))}
                  </select>
                  <button className="border">Use</button>
                </form>
              </>
            )}
            <p className="add-library-example">
              Want to write your own?{" "}
              <button
                className="link"
                onClick={() => {
                  close();
                  startExample();
                }}
              >
                Start from the example library
              </button>
            </p>
          </>
        )}
        {busy && <p role="status">{busy}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="actions">
        <button onClick={close}>Cancel</button>
        {update?.origin && error && (
          <button
            className="primary"
            onClick={() => void download(update.origin!)}
          >
            Try again
          </button>
        )}
      </div>
    </Modal>
  );
}

function Review({
  reading: { library, missing },
  name,
  setName,
  libraries,
  back,
  add,
  close,
}: {
  reading: Reading;
  name: string;
  setName: (name: string) => void;
  libraries: UserLibrary[];
  back?: () => void;
  add: (library: UserLibrary) => void;
  close: () => void;
}) {
  const wanted = { ...library, name: name.trim() };
  const valid = /^[a-z0-9_][\w .+-]*$/i.test(wanted.name);
  const older = libraries.find((l) => libraryId(l) === libraryId(wanted));
  const [main] = library.headers;
  const rival = libraries.find((l) => l !== older && l.headers.includes(main));
  const replaces = catalog.some(({ header }) => header === main);
  const more = library.headers.length - 1;
  const compiled = library.sources.length;
  return (
    <form
      className="add-library"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) add(wanted);
      }}
    >
      <label className="add-library-name">
        Name
        <input
          data-focus
          autoComplete="off"
          spellCheck={false}
          maxLength={48}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {library.description && <p>{library.description}</p>}
      <dl>
        <dt>Include</dt>
        <dd>
          <code>#include "{main}"</code>
          {more > 0 && ` and ${countOf(more, "other header")}`}
        </dd>
        <dt>Compiled</dt>
        <dd title={library.sources.join("\n")}>
          {compiled > 0
            ? countOf(compiled, "C file")
            : library.implementations.length
              ? "The code in its header"
              : "Nothing, it is all in the header"}
        </dd>
        {library.examples.length > 0 && (
          <>
            <dt>Examples</dt>
            <dd>{library.examples.length}</dd>
          </>
        )}
        {library.version && (
          <>
            <dt>Version</dt>
            <dd>{library.version}</dd>
          </>
        )}
        {library.license && (
          <>
            <dt>License</dt>
            <dd>{library.license}</dd>
          </>
        )}
      </dl>
      {missing.length > 0 && (
        <p className="import-warning">
          It also includes {missing.slice(0, 3).join(", ")}
          {missing.length > 3 && ` and ${missing.length - 3} more`}, which is
          not here. If it does not compile, add the library that has it too.
        </p>
      )}
      {rival && (
        <p className="import-warning">
          {rival.name} has a {main} too. Programs get the one from{" "}
          {libraryId(rival) < libraryId(wanted) ? rival.name : wanted.name}.
        </p>
      )}
      {replaces && (
        <p className="import-warning">
          Programs will get this {main} instead of the one that comes with
          Clover Notebook.
        </p>
      )}
      {older && (
        <p>
          This replaces {older.name}
          {older.version && ` ${older.version}`}, which you added before.
        </p>
      )}
      {!valid && (
        <p className="error" role="alert">
          Start the name with a letter or digit, and use only letters, digits,
          spaces and . _ + -
        </p>
      )}
      <div className="actions">
        <button type="button" onClick={back ?? close}>
          {back ? "Back" : "Cancel"}
        </button>
        <button className="primary" disabled={!valid}>
          {older ? "Update library" : "Add library"}
        </button>
      </div>
    </form>
  );
}
