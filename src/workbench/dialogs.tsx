import { useState } from "react";
import type { Binding } from "../editor/symbols";
import type { Doc, Workspace } from "../model";
import { historyLimit, type Project } from "../storage";
import { Modal } from "../ui/common";
import { SymbolSites } from "../ui/RenameSymbol";
import type { Location } from "../ui/Sidebar";
import { shortcuts } from "./shortcuts";
import type { NamePurpose } from "./types";

type Close = { close: () => void };

export function NameDialog({
  purpose,
  initial,
  submit,
  close,
}: Close & {
  purpose: NamePurpose;
  initial: string;
  // Returns the problem to show, or undefined once the name is accepted.
  submit: (name: string) => string | undefined;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  return (
    <Modal title={purpose} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(submit(name));
        }}
      >
        <label>
          {purpose === "Rename workspace" ? "Workspace name" : "File name"}
          <input
            data-focus
            value={name}
            onFocus={(e) =>
              e.target.setSelectionRange(
                0,
                name.lastIndexOf(".") > 0 ? name.lastIndexOf(".") : name.length,
              )
            }
            onChange={(e) => {
              setName(e.target.value);
              setError(undefined);
            }}
          />
        </label>
        {purpose !== "Rename workspace" && (
          <p className="muted">
            .c &nbsp; .h &nbsp; .ccnb &nbsp; .txt &nbsp; .md &nbsp; .json &nbsp;
            .csv &nbsp; .dat
          </p>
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

export function DeleteDialog({
  files,
  confirm,
  close,
}: Close & { files: Doc[]; confirm: () => void }) {
  return (
    <Modal
      title={
        files.length === 1
          ? `Delete ${files[0].name}?`
          : `Delete ${files.length} files?`
      }
      close={close}
    >
      {files.length > 1 && (
        <ul className="delete-files">
          {files.map((f) => (
            <li key={f.id}>{f.name}</li>
          ))}
        </ul>
      )}
      <p>
        {files.length > historyLimit
          ? `Only the last ${historyLimit} files in this list will be recoverable from History. Download a ZIP first to keep them all.`
          : files.length === 1
            ? "A copy will stay in History until cleared or replaced by newer snapshots."
            : "Copies will stay in History until cleared or replaced by newer snapshots."}
      </p>
      <div className="actions">
        <button onClick={close}>Cancel</button>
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
      <p>This permanently removes all saved snapshots and deleted files.</p>
      <div className="actions">
        <button onClick={close}>Cancel</button>
        <button className="danger" onClick={confirm}>
          Clear history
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
        </button>
      ))}
    </Modal>
  );
}

export function ReferencesDialog({
  doc,
  target,
  jumpTo,
  close,
}: Close & {
  doc: Doc;
  target: Binding;
  jumpTo: (location: Location) => void;
}) {
  return (
    <Modal title="Find references" close={close}>
      <p>
        <code>{target.name}</code> · {doc.name} · {target.occurrences.length}{" "}
        matches including the declaration
      </p>
      <SymbolSites doc={doc} target={target} jumpTo={jumpTo} />
    </Modal>
  );
}

export function ShortcutsDialog({ close }: Close) {
  return (
    <Modal title="Keyboard shortcuts" close={close}>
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
    <Modal title="CLOVER NOTEBOOK" close={close}>
      <p>Version 0.1 · Clang 22.1.8 · wasm32-wasi</p>
      <p>
        Code runs in this browser. The first build downloads about 29 MB. Export
        your files for a portable backup. Clearing site data removes local work
        and history.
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
      <a href="./third-party/notices.txt" target="_blank" rel="noreferrer">
        Third-party notices
      </a>
    </Modal>
  );
}
