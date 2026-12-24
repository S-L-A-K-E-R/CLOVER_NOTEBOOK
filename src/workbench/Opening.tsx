import { DownloadBar } from "../ui/DownloadBar";
import type { RepositoryState } from "./useRepository";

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
          <span role="status">Opening {opening.path}</span>
          <button onClick={cancelOpening}>Cancel</button>
        </div>
        <DownloadBar done={opening.done} total={opening.total} />
      </div>
    )
  );
}
