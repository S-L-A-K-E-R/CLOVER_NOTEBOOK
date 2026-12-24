import { useEffect, useState } from "react";
import type { Workspace } from "../model";
import { listChanges, type Change } from "../repositories/commit";
import { err } from "../runtime/protocol";
import { Modal } from "../ui/common";
import { t } from "../i18n/translate";

// Removing a repository deletes its workspace from this browser, so first say
// what exists nowhere else.
export function RemoveRepositoryDialog({
  workspace,
  confirm,
  close,
}: {
  workspace: Workspace;
  confirm: () => void;
  close: () => void;
}) {
  const [changes, setChanges] = useState<Change[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    listChanges(workspace, workspace.repository!).then(
      (next) => current && setChanges(next),
      (problem) => current && setError(err(problem)),
    );
    return () => {
      current = false;
    };
  }, [workspace]);
  const lost = changes?.length ?? 0;
  return (
    <Modal
      title={t("Remove {name} from Clover?", { name: workspace.name })}
      close={close}
    >
      {lost > 0 && (
        <>
          <p className="error">
            {lost === 1
              ? t("1 change is not committed and will be lost:")
              : t("{lost} changes are not committed and will be lost:", {
                  lost,
                })}
          </p>
          <ul className="delete-files">
            {changes!.map(({ path }) => (
              <li key={path}>{path}</li>
            ))}
          </ul>
        </>
      )}
      <p>
        {t(
          "{path} stays on GitHub, and you can open it again at any time. Its History and notebook outputs are only in this browser and will be deleted.",
          { path: workspace.repository!.path },
        )}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button data-focus onClick={close}>
          {t("Cancel")}
        </button>
        <button className="danger" disabled={!changes} onClick={confirm}>
          {lost ? t("Remove and lose changes") : t("Remove")}
        </button>
      </div>
    </Modal>
  );
}
