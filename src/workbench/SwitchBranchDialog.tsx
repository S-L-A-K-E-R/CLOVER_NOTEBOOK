import { useState } from "react";
import { Modal } from "../ui/common";
import type { RepositoryState } from "./useRepository";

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
    <Modal title={`Switch to ${branch}`} close={close}>
      <p>
        {changes.length === 1
          ? `1 change on ${from} is not committed:`
          : `${changes.length} changes on ${from} are not committed:`}
      </p>
      <ul className="delete-files">
        {changes.map(({ path }) => (
          <li key={path}>{path}</li>
        ))}
      </ul>
      <p>
        <b>Leave</b> keeps this work on {from}, where you find it when you
        switch back. <b>Bring</b> moves it to {branch}, still uncommitted.
      </p>
      <div className="actions">
        <button onClick={close}>Cancel</button>
        <button className="border" onClick={() => choose("bring")}>
          Bring to {branch}
        </button>
        <button data-focus className="primary" onClick={() => choose("leave")}>
          Leave on {from}
        </button>
      </div>
    </Modal>
  );
}
