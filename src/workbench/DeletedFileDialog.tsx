import type { Doc } from "../model";
import { comparedTexts } from "../repositories/compare";
import { Modal } from "../ui/common";
import { ReadOnlyChanges } from "../ui/ReadOnlyChanges";
import "./changesBar.css";

// A deleted file has no tab, so its last committed version opens in a window.
export function DeletedFileDialog({
  file,
  close,
}: {
  file: Doc;
  close: () => void;
}) {
  return (
    <Modal title={`Deleted: ${file.name}`} close={close} wide>
      <p>The next commit deletes this file. This is what it contained.</p>
      <div className="deleted-file">
        <ReadOnlyChanges
          name={file.name}
          after={comparedTexts(null, file).after}
        />
      </div>
    </Modal>
  );
}
