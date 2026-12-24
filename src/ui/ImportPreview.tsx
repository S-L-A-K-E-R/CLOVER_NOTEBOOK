import { useState } from "react";
import { importPlan, type Destination, type ImportBatch } from "../imports";
import type { Workspace } from "../model";
import { Modal } from "./common";
import "./import.css";
import { plural, t } from "../i18n/translate";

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
    <Modal title={t("Review import")} close={close}>
      <p>
        {t("{files} to open · {conflicts} conflicting · {skipped} skipped", {
          files: files.length,
          conflicts: conflicts.length,
          skipped: batch.skipped.length,
        })}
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
              {conflict && (
                <span>
                  {t("Conflicts with {name}", { name: conflict.name })}
                </span>
              )}
            </li>
          );
        })}
        {batch.skipped.map(({ path, reason }, i) => (
          <li key={i}>
            <code>{path}</code>
            <span>{t("Skipped · {reason}", { reason })}</span>
          </li>
        ))}
      </ul>
      {files.length > 0 ? (
        <>
          <label>
            {t("Destination")}
            <select
              data-focus
              value={destination}
              onChange={(e) => choose(e.target.value as Destination)}
            >
              <option value="separate">
                {t("New workspace · {name}", { name: batch.name })}
              </option>
              {conflicts.length > 0 && (
                <option value="replace" disabled={repeated || !!blocking}>
                  {t("Replace conflicting files")}
                </option>
              )}
              <option value="both" disabled={!!blocking}>
                {conflicts.length
                  ? t("Keep both in this workspace")
                  : t("Add to this workspace")}
              </option>
            </select>
          </label>
          {destination === "separate" && (
            <p>
              {t(
                "Keep {name} intact. Switch back from Explorer or File → Switch workspace. Switching resets live sessions.",
                { name: workspace.name },
              )}
            </p>
          )}
          {replacing && (
            <p className="error">
              {plural(
                conflicts.length,
                "This overwrites {count} file in {name}. Export a ZIP first if you need a backup.",
                "This overwrites {count} files in {name}. Export a ZIP first if you need a backup.",
                { name: workspace.name },
              )}
            </p>
          )}
          {renamed && (
            <p className="import-warning">
              {t(
                "Renamed files are shown above. C references stay unchanged and may read the original data.",
              )}
            </p>
          )}
          {blocking && (
            <p>
              {t(
                "{name} has a file where this import needs a folder: {file}. Open a new workspace, or rename that file first.",
                { name: workspace.name, file: blocking.name },
              )}
            </p>
          )}
          {repeated && (
            <p>
              {t(
                "Repeated names in this selection require renaming. Import separately to preserve them.",
              )}
            </p>
          )}
          {busy && <p>{t("Wait for the current run to finish.")}</p>}
        </>
      ) : (
        <p>
          {t("Nothing to open. The list above says why each file was skipped.")}
        </p>
      )}
      <div className="actions">
        <button onClick={close}>{t("Cancel")}</button>
        {files.length > 0 && (
          <button
            className={replacing ? "danger" : "primary"}
            disabled={busy}
            onClick={() => apply(destination)}
          >
            {replacing
              ? t("Replace and import")
              : destination === "separate"
                ? t("Open new workspace")
                : t("Import files")}
          </button>
        )}
      </div>
    </Modal>
  );
}
