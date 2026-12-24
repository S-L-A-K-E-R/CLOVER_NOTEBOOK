import { useState } from "react";
import { Modal } from "../ui/common";
import type { RepositoryState } from "./useRepository";
import { rich } from "../i18n/rich";
import { plural, t } from "../i18n/translate";

// Uncommitted work belongs to no branch yet, so the user says where it goes.
export function SwitchBranchDialog({
  repository: { opened, branches, changes },
  branch,
  close,
}: {
  repository: RepositoryState;
  branch: string;
  close: () => void;
}) {
  const [from] = useState(opened!.branch);
  const choose = (where: "leave" | "bring") => {
    close();
    void branches.switchTo(branch, where);
  };
  return (
    <Modal title={t("Switch to {branch}", { branch })} close={close}>
      <p>
        {plural(
          changes.length,
          "{count} change on {from} is not committed:",
          "{count} changes on {from} are not committed:",
          { from },
        )}
      </p>
      <ul className="delete-files">
        {changes.map(({ path }) => (
          <li key={path}>{path}</li>
        ))}
      </ul>
      <p>
        {rich(
          "<b>Leave</b> keeps this work on {from}, where you find it when you switch back. <b>Bring</b> moves it to {branch}, still uncommitted.",
          { from, branch },
        )}
      </p>
      <div className="actions">
        <button onClick={close}>{t("Cancel")}</button>
        <button className="border" onClick={() => choose("bring")}>
          {t("Bring to {branch}", { branch })}
        </button>
        <button data-focus className="primary" onClick={() => choose("leave")}>
          {t("Leave on {from}", { from })}
        </button>
      </div>
    </Modal>
  );
}
