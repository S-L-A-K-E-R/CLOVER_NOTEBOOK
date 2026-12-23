import { useState } from "react";
import { supportsBlocks } from "../codeMap/model";
import type { Target } from "../editor/symbols";
import type { Doc, Workspace } from "../model";
import { basename, dirname } from "../paths";
import { historyLimit } from "../history";
import type { Project } from "../storage";
import { BrandTitle } from "../ui/Brand";
import { Modal } from "../ui/common";
import { filesOf, SymbolSites } from "../ui/RenameSymbol";
import type { Location } from "../ui/Sidebar";
import { repository } from "./links";
import { shortcuts } from "./shortcuts";
import type { Entry, NamePurpose } from "./types";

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
        <option value="">Workspace root</option>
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
  submit,
  close,
}: Close & {
  purpose: NamePurpose;
  initial: string;
  folder?: string;
  folders: string[];
  // Returns the problem to show, or undefined once the name is accepted.
  submit: (name: string, folder: string, visual: boolean) => string | undefined;
}) {
  const [name, setName] = useState(initial);
  const [location, setLocation] = useState(folder);
  const [visual, startVisual] = useState(false);
  const offerVisual = purpose === "New file" && supportsBlocks(name.trim());
  const kind = purpose.endsWith("workspace")
    ? "Workspace"
    : purpose.endsWith("folder")
      ? "Folder"
      : "File";
  const [error, setError] = useState<string>();
  return (
    <Modal title={purpose} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(submit(name, location, offerVisual && visual));
        }}
      >
        <label>
          {kind} name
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
            It starts empty. Your other workspaces stay under File, Switch
            workspace.
          </p>
        )}
        {purpose.startsWith("New") &&
          kind !== "Workspace" &&
          folders.length > 0 && (
            <LocationSelect
              label="Location"
              folders={folders}
              value={location}
              change={(next) => {
                setLocation(next);
                setError(undefined);
              }}
            />
          )}
        {kind === "File" && (
          <p className="muted">
            Any file type works, such as main.c, list.h, lab.ccnb or Makefile.
          </p>
        )}
        {offerVisual && (
          <label className="visual-new">
            <input
              type="checkbox"
              checked={visual}
              onChange={(event) => startVisual(event.target.checked)}
            />
            Start with blocks in an empty file
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary">
            {purpose.startsWith("Rename") ? "Rename" : "Create"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function MoveDialog({
  entry,
  folders,
  submit,
  close,
}: Close & {
  entry: Entry;
  folders: string[];
  submit: (folder: string) => string | undefined;
}) {
  const [current, name] =
    "folder" in entry
      ? [dirname(entry.folder), entry.folder]
      : [
          dirname(entry.files[0].name),
          entry.files.length === 1
            ? basename(entry.files[0].name)
            : `${entry.files.length} files`,
        ];
  const [location, setLocation] = useState(current);
  const [error, setError] = useState<string>();
  return (
    <Modal title={"Move " + name} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(submit(location));
        }}
      >
        <LocationSelect
          label="Move to"
          folders={folders}
          value={location}
          change={(next) => {
            setLocation(next);
            setError(undefined);
          }}
        />
        <p className="muted">
          Moving does not edit your code. Check the #include lines that use the
          old location.
        </p>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary">Move</button>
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
          ? `Delete folder ${folder}?`
          : files.length === 1
            ? `Delete ${files[0].name}?`
            : `Delete ${files.length} files?`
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
          ? "This folder has no files."
          : files.length > historyLimit
            ? `Only the last ${historyLimit} files in this list will be recoverable from History. Download a ZIP first to keep them all.`
            : files.length === 1
              ? "A copy will stay in History until cleared or replaced by newer snapshots."
              : "Copies will stay in History until cleared or replaced by newer snapshots."}
      </p>
      <div className="actions">
        <button data-focus onClick={close}>
          Cancel
        </button>
        <button className="danger" onClick={confirm}>
          Delete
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
    <Modal title="Clear local history?" close={close}>
      <p>
        This permanently removes every earlier version, snapshot and deleted
        file. The files in your workspace stay as they are.
      </p>
      <div className="actions">
        <button data-focus onClick={close}>
          Cancel
        </button>
        <button className="danger" onClick={confirm}>
          Clear history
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
    <Modal title="Keep the terminal on top?" close={close}>
      <p>
        Your browser asks for one more click here, in the main window. The
        terminal then stays above all your other windows.
      </p>
      <div className="actions">
        <button onClick={close}>Cancel</button>
        <button className="primary" data-focus onClick={confirm}>
          Keep on top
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
    <Modal title="Switch workspace" close={close}>
      <p>
        Current workspace · {current.name}. Switching resets live sessions.
        Files and saved outputs stay in each workspace.
      </p>
      {busy && <p>Finish or stop the current run first.</p>}
      {others.map((project, i) => (
        <button
          className="workspace-switch"
          key={i}
          disabled={busy}
          onClick={() => switchTo(project)}
        >
          {project.workspace.name} · {project.workspace.files.length} files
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
    <Modal title="Find references" close={close}>
      <p>
        <code>{target.name}</code> · {filesOf(files, target)} ·{" "}
        {target.occurrences.length} matches including the declaration
      </p>
      <SymbolSites files={files} target={target} jumpTo={jumpTo} />
    </Modal>
  );
}

export function ShortcutsDialog({ close }: Close) {
  return (
    <Modal title="Shortcuts" close={close}>
      <div className="shortcuts">
        {shortcuts.map(([name, key]) => (
          <div key={name}>
            {name}
            <kbd>{key}</kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function AboutDialog({ close }: Close) {
  return (
    <Modal title="About Clover" close={close}>
      <div className="about-brand">
        <BrandTitle />
        <p>Version 0.1 · Clang 22.1.8 · wasm32-wasi</p>
      </div>
      <p>
        Code runs in this browser. The first build downloads about 29 MB. Export
        your files for a portable backup, or sync them with your GitHub account.
        Clearing site data removes local work and history.
      </p>
      <p>
        Choose the execution mode in the notebook toolbar. Ctrl+Enter runs the
        selected cell in Free mode. In Top to bottom mode, it starts fresh and
        runs through that cell. Run All always starts at the top. Use
        Declarations for functions and global types. Markdown renders on
        Ctrl+Enter.
      </p>
      <p>
        Use Libraries for the built-in headers and example programs. The Raylib
        adapter supports a subset of 2D calls.
      </p>
      <dl className="about-list">
        <dt>Created by</dt>
        <dd>
          <a
            href="https://github.com/S-L-A-K-E-R"
            target="_blank"
            rel="noreferrer"
          >
            Simon Céleste VANDAMME (S-L-A-K-E-R)
          </a>
        </dd>
        <dt>Built with</dt>
        <dd>
          Clang and LLVM, WASI libc, CodeMirror, React and Lucide, among others.
          Their licenses are in the third-party notices.
        </dd>
        <dt>License</dt>
        <dd>Free and open source under the MIT license.</dd>
      </dl>
      <p className="about-links">
        <a href={repository} target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
        <a
          href={repository + "/blob/main/LICENSE"}
          target="_blank"
          rel="noreferrer"
        >
          License
        </a>
        <a href="./third-party/notices.txt" target="_blank" rel="noreferrer">
          Third-party notices
        </a>
      </p>
    </Modal>
  );
}
