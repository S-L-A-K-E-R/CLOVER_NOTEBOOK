import type { Doc } from "../model";
import { included } from "../catalog";
import { Modal } from "../ui/common";
import type { UserLibrary } from "../userLibraries/library";
import { t } from "../i18n/translate";

export function RemoveLibraryDialog({
  library,
  files,
  confirm,
  close,
}: {
  library: UserLibrary;
  files: Doc[];
  confirm: () => void;
  close: () => void;
}) {
  const users = files.filter((file) => {
    const headers = included(file);
    return library.headers.some((header) => headers.has(header));
  });
  return (
    <Modal title={t("Remove {name}?", { name: library.name })} close={close}>
      <p>
        {t("Programs can no longer include it, in any workspace.")}
        {library.origin
          ? t("It stays on GitHub in {path}, so you can add it again.", {
              path: library.origin.path,
            })
          : t(
              "Clover Notebook’s copy of its files is deleted from this browser.",
            )}
      </p>
      {users.length > 0 && (
        <>
          <p className="import-warning">
            {t("Still included in this workspace by:")}
          </p>
          <ul className="delete-files">
            {users.map((file) => (
              <li key={file.id}>{file.name}</li>
            ))}
          </ul>
        </>
      )}
      <div className="actions">
        <button data-focus onClick={close}>
          {t("Cancel")}
        </button>
        <button className="danger" onClick={confirm}>
          {t("Remove")}
        </button>
      </div>
    </Modal>
  );
}
