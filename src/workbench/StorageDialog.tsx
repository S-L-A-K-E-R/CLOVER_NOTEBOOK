import { useEffect, useState } from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { formatNumber, t } from "../i18n/translate";
import { isLow, makeRoom } from "../storageSpace";
import { Modal } from "../ui/common";
import type { Autosave } from "./useAutosave";
import type { StorageSpace } from "./useStorageSpace";
import "./storage.css";

const size = (bytes: number) => {
  const megabytes = bytes / 1024 / 1024;
  return megabytes < 1024
    ? `${formatNumber(Math.round(megabytes))} MiB`
    : `${formatNumber(Math.round(megabytes / 102.4) / 10)} GiB`;
};

export function StorageDialog({
  space: { space, refresh, keep },
  save,
  exportWorkspace,
  sync,
  close,
}: {
  space: StorageSpace;
  save: Autosave;
  exportWorkspace: () => void;
  sync: () => void;
  close: () => void;
}) {
  const [refused, setRefused] = useState(false);
  const [freed, setFreed] = useState(false);
  useEffect(() => void refresh(), [refresh]);
  async function free() {
    await makeRoom();
    setFreed(true);
    await refresh();
    save.retry();
  }
  return (
    <Modal title={t("Saved work and storage")} close={close}>
      <div className="storage">
        <p role="status">
          {save.isSaved
            ? t("Everything is saved in this browser.")
            : save.blocked
              ? t(
                  "Your newest changes are not saved. The last save is still there. Export the workspace before you close this tab.",
                )
              : save.status}
        </p>
        {space && (
          <>
            <p className="storage-size">
              {/* Only a small number of free bytes can be trusted. */}
              {isLow(space)
                ? t("{used} used, {left} left", {
                    used: size(space.used),
                    left: size(space.left),
                  })
                : t("{used} used", { used: size(space.used) })}
            </p>
            <div className="storage-kept">
              {space.kept ? <ShieldCheck /> : <ShieldAlert />}
              <p>
                {space.kept
                  ? t(
                      "Protected. The browser will not delete your work to free space.",
                    )
                  : refused
                    ? t(
                        "The browser did not agree. Check the permissions of this site, or try again after using Clover Notebook for a few days.",
                      )
                    : t(
                        "Not protected yet. The browser may delete your work if this computer runs out of space.",
                      )}
              </p>
              {!space.kept && (
                <button
                  className="border"
                  onClick={async () => setRefused(!(await keep()))}
                >
                  {t("Protect my work")}
                </button>
              )}
            </div>
          </>
        )}
        <div className="storage-kept">
          <p>
            {freed
              ? t("Done. The compiler downloads again at the next run.")
              : t(
                  "Free space by removing the downloaded compiler. It downloads again at the next run, and your files stay.",
                )}
          </p>
          <button className="border" disabled={freed} onClick={free}>
            {t("Free space")}
          </button>
        </div>
        <p>
          {t(
            "Clearing this site’s data in the browser deletes your work. An export or a sync with GitHub keeps a copy elsewhere.",
          )}
        </p>
      </div>
      <div className="actions">
        <button className="border" onClick={sync}>
          {t("Sync with GitHub…")}
        </button>
        <button data-focus className="primary" onClick={exportWorkspace}>
          {t("Export workspace ZIP")}
        </button>
      </div>
    </Modal>
  );
}
