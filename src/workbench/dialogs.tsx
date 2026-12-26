import { useDeferredValue, useMemo, useState } from "react";
import { version } from "../../package.json";
import type { Target } from "../editor/symbols";
import type { Doc, Workspace } from "../model";
import { isNotebook, notebookName } from "../language";
import { basename, dirname } from "../paths";
import { historyLimit } from "../history";
import type { Project } from "../storage";
import { BrandTitle } from "../ui/Brand";
import { keyHint, Modal } from "../ui/common";
import { filesOf, SymbolSites } from "../ui/RenameSymbol";
import type { PathUpdate } from "../references/update";
import { PathUpdates } from "./PathUpdates";
import { LanguageSwitch } from "../ui/LanguageSwitch";
import type { Location } from "../ui/Sidebar";
import { repository, website } from "./links";
import { shortcuts } from "./shortcuts";
import type { Entry, NamePurpose } from "./types";
import { rich } from "../i18n/rich";
import { msg, plural, t } from "../i18n/translate";

type Close = { close: () => void };

function LocationSelect({
  label,
  folders,
  value,
  change,
}: {
  label: string;
  folders: string[];
  value: string;
  change: (folder: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{t("Workspace root")}</option>
        {folders.map((folder) => (
          <option key={folder}>{folder}</option>
        ))}
      </select>
    </label>
  );
}

export function NameDialog({
  purpose,
  initial,
  folder = "",
  folders,
  updates,
  submit,
  close,
}: Close & {
  purpose: NamePurpose;
  initial: string;
  folder?: string;
  folders: string[];
  // For a rename: the places in other files that would follow this name.
  updates?: (name: string) => PathUpdate[];
  // Returns the problem to show, or undefined once the name is accepted.
  submit: (
    name: string,
    folder: string,
    skipped: ReadonlySet<string>,
  ) => string | undefined;
}) {
  const [name, setName] = useState(initial);
  const [location, setLocation] = useState(folder);
  const [skipped, skip] = useState<ReadonlySet<string>>(new Set());
  // Reads other files, so typing never waits for it.
  const typed = useDeferredValue(name);
  const found = useMemo(() => updates?.(typed) ?? [], [typed]);
  const kind = purpose.endsWith("workspace")
    ? "Workspace"
    : purpose.endsWith("folder")
      ? "Folder"
      : "File";
  const [error, setError] = useState<string>();
  return (
    <Modal title={t(purposes[purpose])} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(submit(name, location, skipped));
        }}
      >
        <label>
          {t(nameLabels[kind])}
          <input
            data-focus
            value={name}
            onFocus={(e) =>
              e.target.setSelectionRange(
                0,
                kind === "File" && name.lastIndexOf(".") > 0
                  ? name.lastIndexOf(".")
                  : name.length,
              )
            }
            onChange={(e) => {
              setName(e.target.value);
              setError(undefined);
            }}
          />
        </label>
        {purpose === "New workspace" && (
          <p className="muted">
            {t(
              "It starts empty. Your other workspaces stay under File, Switch workspace.",
            )}
          </p>
        )}
        {purpose.startsWith("New") &&
          kind !== "Workspace" &&
          folders.length > 0 && (
            <LocationSelect
              label={t("Location")}
              folders={folders}
              value={location}
              change={(next) => {
                setLocation(next);
                setError(undefined);
              }}
            />
          )}
        {kind === "File" && isNotebook(name.trim()) && (
          <div className="language-field">
            {t("Language||programming")}
            <LanguageSwitch
              value={name.trim().endsWith(".cppcnb") ? "c++" : "c"}
              change={(language) => {
                setName(notebookName(name.trim(), language));
                setError(undefined);
              }}
            />
          </div>
        )}
        {kind === "File" && (
          <p className="muted">
            {t(
              "Any file type works, such as main.c, app.cpp, list.h, lab.ccnb, lab.cppcnb or Makefile.",
            )}
          </p>
        )}
        <PathUpdates updates={found} skipped={skipped} skip={skip} />
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="primary">
            {purpose.startsWith("Rename") ? t("Rename") : t("Create")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const purposes: Record<NamePurpose, string> = {
  "New file": msg("New file"),
  "New C++ file": msg("New C++ file"),
  "New notebook": msg("New notebook"),
  "New folder": msg("New folder"),
  "New workspace": msg("New workspace"),
  "Rename file": msg("Rename file"),
  "Rename folder": msg("Rename folder"),
  "Rename workspace": msg("Rename workspace"),
};
const nameLabels = {
  File: msg("File name"),
  Folder: msg("Folder name"),
  Workspace: msg("Workspace name"),
};

export function MoveDialog({
  entry,
  to,
  folders,
  updates,
  submit,
  close,
}: Close & {
  entry: Entry;
  to?: string;
  folders: string[];
  // The places in all files that would follow the move.
  updates: (folder: string) => PathUpdate[];
  submit: (folder: string, skipped: ReadonlySet<string>) => string | undefined;
}) {
  const [current, name] =
    "folder" in entry
      ? [dirname(entry.folder), entry.folder]
      : [
          dirname(entry.files[0].name),
          entry.files.length === 1
            ? basename(entry.files[0].name)
            : plural(entry.files.length, "{count} file", "{count} files"),
        ];
  const [location, setLocation] = useState(to ?? current);
  const [skipped, skip] = useState<ReadonlySet<string>>(new Set());
  const found = useMemo(() => updates(location), [location]);
  const [error, setError] = useState<string>();
  return (
    <Modal title={t("Move {name}", { name })} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(submit(location, skipped));
        }}
      >
        <LocationSelect
          label={t("Move to")}
          folders={folders}
          value={location}
          change={(next) => {
            setLocation(next);
            setError(undefined);
          }}
        />
        <PathUpdates updates={found} skipped={skipped} skip={skip} />
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="primary">{t("Move")}</button>
        </div>
      </form>
    </Modal>
  );
}

export function DeleteDialog({
  files,
  folder,
  confirm,
  close,
}: Close & { files: Doc[]; folder?: string; confirm: () => void }) {
  return (
    <Modal
      title={
        folder !== undefined
          ? t("Delete folder {folder}?", { folder })
          : files.length === 1
            ? t("Delete {name}?", { name: files[0].name })
            : plural(
                files.length,
                "Delete {count} file?",
                "Delete {count} files?",
              )
      }
      close={close}
    >
      {(files.length > 1 || (folder && files.length > 0)) && (
        <ul className="delete-files">
          {files.map((f) => (
            <li key={f.id}>{f.name}</li>
          ))}
        </ul>
      )}
      <p>
        {!files.length
          ? t("This folder has no files.")
          : files.length > historyLimit
            ? t(
                "Only the last {historyLimit} files in this list will be recoverable from History. Download a ZIP first to keep them all.",
                { historyLimit },
              )
            : files.length === 1
              ? t(
                  "A copy will stay in History until cleared or replaced by newer snapshots.",
                )
              : t(
                  "Copies will stay in History until cleared or replaced by newer snapshots.",
                )}
      </p>
      <div className="actions">
        <button data-focus onClick={close}>
          {t("Cancel")}
        </button>
        <button className="danger" onClick={confirm}>
          {t("Delete")}
        </button>
      </div>
    </Modal>
  );
}

export function ClearHistoryDialog({
  confirm,
  close,
}: Close & { confirm: () => void }) {
  return (
    <Modal title={t("Clear local history?")} close={close}>
      <p>
        {t(
          "This permanently removes every earlier version, snapshot and deleted file. The files in your workspace stay as they are.",
        )}
      </p>
      <div className="actions">
        <button data-focus onClick={close}>
          {t("Cancel")}
        </button>
        <button className="danger" onClick={confirm}>
          {t("Clear history")}
        </button>
      </div>
    </Modal>
  );
}

// Browsers ignore a click on the pin when it is in another window.
export function PinTerminalDialog({
  confirm,
  close,
}: Close & { confirm: () => void }) {
  return (
    <Modal title={t("Keep the terminal on top?")} close={close}>
      <p>
        {t(
          "Your browser asks for one more click here, in the main window. The terminal then stays above all your other windows.",
        )}
      </p>
      <div className="actions">
        <button onClick={close}>{t("Cancel")}</button>
        <button className="primary" data-focus onClick={confirm}>
          {t("Keep on top")}
        </button>
      </div>
    </Modal>
  );
}

export function WorkspacesDialog({
  current,
  others,
  busy,
  switchTo,
  close,
}: Close & {
  current: Workspace;
  others: Project[];
  busy: boolean;
  switchTo: (project: Project) => void;
}) {
  return (
    <Modal title={t("Switch workspace")} close={close}>
      <p>
        {t(
          "Current workspace · {name}. Switching resets live sessions. Files and saved outputs stay in each workspace.",
          { name: current.name },
        )}
      </p>
      {busy && <p>{t("Finish or stop the current run first.")}</p>}
      {others.map((project, i) => (
        <button
          className="workspace-switch"
          key={i}
          disabled={busy}
          onClick={() => switchTo(project)}
        >
          {project.workspace.name} ·{" "}
          {plural(
            project.workspace.files.length,
            "{count} file",
            "{count} files",
          )}
          {project.workspace.repository &&
            ` · ${project.workspace.repository.path}`}
        </button>
      ))}
    </Modal>
  );
}

export function ReferencesDialog({
  files,
  target,
  jumpTo,
  close,
}: Close & {
  files: Doc[];
  target: Target;
  jumpTo: (location: Location) => void;
}) {
  return (
    <Modal title={t("Find references")} close={close}>
      <p>
        {rich(
          "<code>{name}</code> · {files} · {matches} including the declaration",
          {
            name: target.name,
            files: filesOf(files, target),
            matches: plural(
              target.occurrences.length,
              "{count} match",
              "{count} matches",
            ),
          },
        )}
      </p>
      <SymbolSites files={files} target={target} jumpTo={jumpTo} />
    </Modal>
  );
}

export function ShortcutsDialog({ close }: Close) {
  return (
    <Modal title={t("Shortcuts")} close={close}>
      <div className="shortcuts">
        {shortcuts.map(([name, key]) => (
          <div key={name}>
            {t(name)}
            {keyHint(t(key))}
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function AboutDialog({ close }: Close) {
  return (
    <Modal title={t("About Clover Notebook")} close={close}>
      <div className="about-brand">
        <BrandTitle />
        <p>
          {t("Version {version} · Clang 22.1.8 · wasm32-wasi", { version })}
        </p>
      </div>
      <p>
        {t(
          "Code runs in this browser. The first build downloads about 29 MB. Export your files for a portable backup, or sync them with your GitHub account. Clearing site data removes local work and history.",
        )}
      </p>
      <p>
        {t(
          "Choose the execution mode in the notebook toolbar. Ctrl+Enter runs the selected cell in Free mode. In Top to bottom mode, it starts fresh and runs through that cell. Run All always starts at the top. Use Declarations for functions and global types. Markdown renders on Ctrl+Enter.",
        )}
      </p>
      <p>
        {t(
          "Use Libraries for the built-in headers and example programs. The Raylib adapter supports a subset of 2D calls.",
        )}
      </p>
      <dl className="about-list">
        <dt>{t("Website")}</dt>
        <dd>
          <a href={website} target="_blank" rel="noreferrer">
            clover-notebook.net
          </a>
        </dd>
        <dt>{t("Created by")}</dt>
        <dd>
          <a
            href="https://github.com/S-L-A-K-E-R"
            target="_blank"
            rel="noreferrer"
          >
            Simon Céleste VANDAMME (S-L-A-K-E-R)
          </a>
        </dd>
        <dt>{t("Built with")}</dt>
        <dd>
          {t(
            "Clang and LLVM, WASI libc, CodeMirror, React and Lucide, among others. Their licenses are in the third-party notices.",
          )}
        </dd>
        <dt>{t("License")}</dt>
        <dd>{t("Free and open source under the MIT license.")}</dd>
      </dl>
      <p className="about-links">
        <a href={repository} target="_blank" rel="noreferrer">
          {t("Source on GitHub")}
        </a>
        <a
          href={repository + "/blob/main/LICENSE"}
          target="_blank"
          rel="noreferrer"
        >
          {t("License")}
        </a>
        <a href="./third-party/notices.txt" target="_blank" rel="noreferrer">
          {t("Third-party notices")}
        </a>
      </p>
    </Modal>
  );
}
