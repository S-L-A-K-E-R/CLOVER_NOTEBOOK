import { useCallback, useState } from "react";
import { listAll } from "../repositories/keys";
import { err } from "../runtime/protocol";
import type { Fetch, RepositoryInfo } from "../sync/github";
import type { RepositoryKeys } from "./useRepositoryKeys";

type Listed = { keys: string; found: RepositoryInfo[]; error?: string };

// The user's repositories on GitHub. It lives above the workbench, so that the
// last list shows at once after switching workspace, while a new one loads.
export function useRepositoryList(keys: RepositoryKeys, fetcher: Fetch) {
  const [listed, setListed] = useState<Listed>();
  const [loading, setLoading] = useState(false);
  const allKeys = keys.all.join("\n");
  // Returns how to stop.
  const load = useCallback(() => {
    if (!allKeys) return () => {};
    const abort = new AbortController();
    setLoading(true);
    listAll(allKeys.split("\n"), fetcher, abort.signal)
      .then(
        (found) => {
          if (!abort.signal.aborted) setListed({ keys: allKeys, found });
        },
        (problem) => {
          if (abort.signal.aborted) return;
          setListed((old) => ({
            keys: allKeys,
            found: old?.keys === allKeys ? old.found : [],
            error: err(problem),
          }));
        },
      )
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => {
      abort.abort();
      setLoading(false);
    };
  }, [allKeys, fetcher]);
  // Another account's repositories must not show after signing out.
  const current = listed?.keys === allKeys ? listed : undefined;
  return { found: current?.found, error: current?.error, loading, load };
}
export type RepositoryList = ReturnType<typeof useRepositoryList>;
