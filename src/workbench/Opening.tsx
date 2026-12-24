import { DownloadBar } from "../ui/DownloadBar";
import type { RepositoryState } from "./useRepository";
import { t } from "../i18n/translate";

// The repository that is being downloaded, if any.
export function Opening({
  repository: { opening, cancelOpening },
}: {
  repository: RepositoryState;
}) {
  return (
    opening && (
      <div className="github-opening">
        <div>
          <span role="status">
            {t("Opening {path}", { path: opening.path })}
          </span>
          <button onClick={cancelOpening}>{t("Cancel")}</button>
        </div>
        <DownloadBar done={opening.done} total={opening.total} />
      </div>
    )
  );
}
