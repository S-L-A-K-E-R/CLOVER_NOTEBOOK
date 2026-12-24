import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExternalLink, FileArchive, FolderOpen } from "lucide-react";
import { catalog } from "../catalog";
import type { Language } from "../language";
import { allFolders, type Workspace } from "../model";
import { isInside } from "../paths";
import { readLink, readPlace } from "../repositories/link";
import { err } from "../runtime/protocol";
import type { Fetch } from "../sync/github";
import { Modal } from "../ui/common";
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
import { rich } from "../i18n/rich";
import { listOf, plural, t } from "../i18n/translate";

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
  startExample: (language: Language) => void;
  close: () => void;
}) {
  const [link, setLink] = useState("");
  const [reading, setReading] = useState<Reading>();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const work = useRef<AbortController>(undefined);
  // A library is available to every program, also in workspaces that are trusted.
  const folders = workspace.untrusted ? [] : libraryFolders(workspace);
  const [folder, setFolder] = useState(folders[0]);

  const exampleButton = (language: Language) => (text: ReactNode) => (
    <button
      className="link"
      onClick={() => {
        close();
        startExample(language);
      }}
    >
      {text}
    </button>
  );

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
    look(t("Getting {path} from GitHub…", { path: origin.path }), (signal) =>
      fromGitHub(origin, keys, fetcher, signal, (done, total) => {
        if (!signal.aborted && total)
          setBusy(
            t("Getting {path} from GitHub… {done} of {total}", {
              path: origin.path,
              done,
              total,
            }),
          );
      }),
    );
  useEffect(() => {
    if (update?.origin) void download(update.origin);
    return () => work.current?.abort();
  }, []);
  const pick = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length)
      void look(t("Reading the files…"), () => fromFiles(files));
  };

  const title = update
    ? t("Update {name}", { name: update.name })
    : t("Add a library");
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
              {rich(
                "A library is a folder with one or more headers (<code>.h</code> or <code>.hpp</code>) and usually source files. Clover Notebook compiles it once and links it into programs that include it. <link>What a library needs{icon}</link>",
                {
                  icon: <ExternalLink />,
                  link: (text) => (
                    <a href={guide} target="_blank" rel="noreferrer">
                      {text}
                    </a>
                  ),
                },
              )}
            </p>
            <h3>{t("From your computer")}</h3>
            <div className="add-library-row">
              <label className="button border">
                <FolderOpen />
                {t("Choose a folder")}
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
                {t("Choose a ZIP or files")}
                <input type="file" multiple onChange={(e) => pick(e.target)} />
              </label>
            </div>
            <h3>{t("From GitHub")}</h3>
            {repositories.length > 0 && (
              <select
                aria-label={t("Your repositories")}
                value=""
                disabled={!!busy}
                onChange={(e) =>
                  void download({ path: e.target.value, folder: "" })
                }
              >
                <option value="" disabled>
                  {t("Choose one of your repositories")}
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
                    t(
                      "Enter a repository such as DaveGamble/cJSON, or its link on GitHub.",
                    ),
                  );
                void download({ path: origin.path, ...readPlace(link) });
              }}
            >
              <input
                aria-label={t("Repository or link")}
                placeholder={t(
                  "owner/name, or a link to a repository or folder",
                )}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                value={link}
                onChange={(e) => setLink(e.target.value)}
              />
              <button className="border" disabled={!link.trim() || !!busy}>
                {t("Get")}
              </button>
            </form>
            {folder && (
              <>
                <h3>{t("From this workspace")}</h3>
                <form
                  className="add-library-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void look(t("Reading the files…"), () =>
                      fromWorkspace(workspace.files, folder),
                    );
                  }}
                >
                  <select
                    aria-label={t("Folder of this workspace")}
                    value={folder}
                    onChange={(e) => setFolder(e.target.value)}
                  >
                    {folders.map((path) => (
                      <option key={path}>{path}</option>
                    ))}
                  </select>
                  <button className="border">{t("Use")}</button>
                </form>
              </>
            )}
            <p className="add-library-example">
              {rich(
                "Want to write your own? Start from the example library in <c>C</c> or <cpp>C++</cpp>.",
                { c: exampleButton("c"), cpp: exampleButton("c++") },
              )}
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
        <button onClick={close}>{t("Cancel")}</button>
        {update?.origin && error && (
          <button
            className="primary"
            onClick={() => void download(update.origin!)}
          >
            {t("Try again")}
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
        {t("Name")}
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
        <dt>{t("Include")}</dt>
        <dd>
          <code>{`#include "${main}"`}</code>
          {more > 0 &&
            " " +
              plural(
                more,
                "and {count} other header",
                "and {count} other headers",
              )}
        </dd>
        <dt>{t("Compiled")}</dt>
        <dd title={library.sources.join("\n")}>
          {compiled > 0
            ? plural(compiled, "{count} source file", "{count} source files")
            : library.implementations.length
              ? t("The code in its header")
              : t("Nothing, it is all in the header")}
        </dd>
        {library.examples.length > 0 && (
          <>
            <dt>{t("Examples")}</dt>
            <dd>{library.examples.length}</dd>
          </>
        )}
        {library.version && (
          <>
            <dt>{t("Version")}</dt>
            <dd>{library.version}</dd>
          </>
        )}
        {library.license && (
          <>
            <dt>{t("License")}</dt>
            <dd>{library.license}</dd>
          </>
        )}
      </dl>
      {missing.length > 0 && (
        <p className="import-warning">
          {t(
            "It also includes files that are not here: {files}. If it does not compile, add the library that has them too.",
            { files: listOf(missing) },
          )}
        </p>
      )}
      {rival && (
        <p className="import-warning">
          {t("{name} has a {header} too. Programs get the one from {first}.", {
            name: rival.name,
            header: main,
            first:
              libraryId(rival) < libraryId(wanted) ? rival.name : wanted.name,
          })}
        </p>
      )}
      {replaces && (
        <p className="import-warning">
          {t(
            "Programs will get this {main} instead of the one that comes with Clover Notebook.",
            { main },
          )}
        </p>
      )}
      {older && (
        <p>
          {t("This replaces {library}, which you added before.", {
            library: [older.name, older.version].filter(Boolean).join(" "),
          })}
        </p>
      )}
      {!valid && (
        <p className="error" role="alert">
          {t(
            "Start the name with a letter or digit, and use only letters, digits, spaces and . _ + -",
          )}
        </p>
      )}
      <div className="actions">
        <button type="button" onClick={back ?? close}>
          {back ? t("Back") : t("Cancel")}
        </button>
        <button className="primary" disabled={!valid}>
          {older ? t("Update library") : t("Add library")}
        </button>
      </div>
    </form>
  );
}
