import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import type { Workspace } from "../model";
import { Modal } from "../ui/common";
import { rich } from "../i18n/rich";
import { t } from "../i18n/translate";
import "./trust.css";

type Untrusted = NonNullable<Workspace["untrusted"]>;

// Another page can open this window at any moment, so a click that was meant
// for something else must not agree to anything.
const settleTime = 700;

// Before code from a link runs for the first time, and once when it opens.
export function TrustDialog({
  untrusted: { repository },
  running,
  confirm,
  close,
}: {
  untrusted: Untrusted;
  running: boolean;
  confirm: () => void;
  close: () => void;
}) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), settleTime);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Modal title={t("Do you trust this code?")} close={close}>
      <p>
        {repository
          ? rich(
              "It comes from <b>{repository}</b> on GitHub. It is not official code of Clover Notebook.",
              {
                b: (text) => <b className="code-origin">{text}</b>,
                repository,
              },
            )
          : t(
              "It comes from a link. It is not official code of Clover Notebook, and anyone can make such a link.",
            )}
      </p>
      <p>
        {t(
          "You can read and edit it now. Run it only if you trust who wrote it.",
        )}
      </p>
      <div className="actions">
        <button data-focus onClick={close}>
          {t("Read it first")}
        </button>
        <button className="primary" disabled={!settled} onClick={confirm}>
          {running ? t("Trust and run") : t("Trust this code")}
        </button>
      </div>
    </Modal>
  );
}

// Stays above the editor until the user has decided.
export function TrustBar({ ask }: { ask: () => void }) {
  return (
    <div className="trust-bar" role="group" aria-label={t("Untrusted code")}>
      <ShieldAlert />
      <span>
        {t("This code is not from Clover Notebook. Read it before you run it.")}
      </span>
      <button className="border" onClick={ask}>
        {t("Trust this code")}
      </button>
    </div>
  );
}
