import type { Doc } from "../model";
import { comparedTexts } from "../repositories/compare";
import { Modal } from "../ui/common";
import { ReadOnlyChanges } from "../ui/ReadOnlyChanges";
import "./changesBar.css";
import { t } from "../i18n/translate";

// A deleted file has no tab, so its last committed version opens in a window.
export function DeletedFileDialog({
  file,
  close,
}: {
  file: Doc;
  close: () => void;
}) {
  return (
    <Modal title={t("Deleted: {name}", { name: file.name })} close={close} wide>
      <p>
        {t("The next commit deletes this file. This is what it contained.")}
      </p>
      <div className="deleted-file">
        <ReadOnlyChanges
          name={file.name}
          after={comparedTexts(null, file).after}
        />
      </div>
    </Modal>
  );
}
