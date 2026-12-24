import type { Doc } from "../model";
import { included } from "../catalog";
import { Modal } from "../ui/common";
import type { UserLibrary } from "../userLibraries/library";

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
    <Modal title={`Remove ${library.name}?`} close={close}>
      <p>
        Programs can no longer include it, in any workspace.{" "}
        {library.origin
          ? `It stays on GitHub in ${library.origin.path}, so you can add it again.`
          : "Clover Notebook’s copy of its files is deleted from this browser."}
      </p>
      {users.length > 0 && (
        <>
          <p className="import-warning">Still included in this workspace by:</p>
          <ul className="delete-files">
            {users.map((file) => (
              <li key={file.id}>{file.name}</li>
            ))}
          </ul>
        </>
      )}
      <div className="actions">
        <button data-focus onClick={close}>
          Cancel
        </button>
        <button className="danger" onClick={confirm}>
          Remove
        </button>
      </div>
    </Modal>
  );
}
