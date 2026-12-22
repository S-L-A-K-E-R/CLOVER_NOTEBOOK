import { useState } from "react";
import { importPlan, type Destination, type ImportBatch } from "../imports";
import type { Workspace } from "../model";
import { Modal } from "./common";
import "./import.css";

export function ImportPreview({
  batch,
  workspace,
  busy,
  close,
  apply,
}: {
  batch: ImportBatch;
  workspace: Workspace;
  busy: boolean;
  close: () => void;
  apply: (destination: Destination) => void;
}) {
  const [destination, choose] = useState<Destination>("separate");
  const { files, conflicts, repeated, blocking } = importPlan(
    workspace,
    batch,
    destination,
  );
  const replacing = destination === "replace" && conflicts.length > 0;
  const renamed = files.some((f, i) => f.name !== batch.files[i].name);
  return (
    <Modal title="Review import" close={close}>
      <p>
        {files.length} to open · {conflicts.length} conflicting ·{" "}
        {batch.skipped.length} skipped
      </p>
      <ul className="import-list">
        {files.map((f, i) => {
          const original = batch.files[i].name;
          const conflict = conflicts.find(
            (d) => d.name.toLowerCase() === original.toLowerCase(),
          );
          return (
            <li key={f.id}>
              <code>
                {original}
                {f.name !== original && " → " + f.name}
              </code>
              {conflict && <span>Conflicts with {conflict.name}</span>}
            </li>
          );
        })}
        {batch.skipped.map(({ path, reason }, i) => (
          <li key={i}>
            <code>{path}</code>
            <span>Skipped · {reason}</span>
          </li>
        ))}
      </ul>
      {files.length > 0 ? (
        <>
          <label>
            Destination
            <select
              data-focus
              value={destination}
              onChange={(e) => choose(e.target.value as Destination)}
            >
              <option value="separate">New workspace · {batch.name}</option>
              {conflicts.length > 0 && (
                <option value="replace" disabled={repeated || !!blocking}>
                  Replace conflicting files
                </option>
              )}
              <option value="both" disabled={!!blocking}>
                {conflicts.length
                  ? "Keep both in this workspace"
                  : "Add to this workspace"}
              </option>
            </select>
          </label>
          {destination === "separate" && (
            <p>
              Keep {workspace.name} intact. Switch back from Explorer or File →
              Switch workspace. Switching resets live sessions.
            </p>
          )}
          {replacing && (
            <p className="error">
              This overwrites {conflicts.length} file(s) in {workspace.name}.
              Export a ZIP first if you need a backup.
            </p>
          )}
          {renamed && (
            <p className="import-warning">
              Renamed files are shown above. C references stay unchanged and may
              read the original data.
            </p>
          )}
          {blocking && (
            <p>
              {workspace.name} has a file where this import needs a folder:{" "}
              {blocking.name}. Open a new workspace, or rename that file first.
            </p>
          )}
          {repeated && (
            <p>
              Repeated names in this selection require renaming. Import
              separately to preserve them.
            </p>
          )}
          {busy && <p>Wait for the current run to finish.</p>}
        </>
      ) : (
        <p>Nothing to open. The list above says why each file was skipped.</p>
      )}
      <div className="actions">
        <button onClick={close}>Cancel</button>
        {files.length > 0 && (
          <button
            className={replacing ? "danger" : "primary"}
            disabled={busy}
            onClick={() => apply(destination)}
          >
            {replacing
              ? "Replace and import"
              : destination === "separate"
                ? "Open new workspace"
                : "Import files"}
          </button>
        )}
      </div>
    </Modal>
  );
}
