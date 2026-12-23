import { useEffect, useState } from "react";
import { withKeys } from "../repositories/keys";
import { findAccount, type Account, type Fetch } from "../sync/github";
import type { RepositoryKeys } from "./useRepositoryKeys";

// The GitHub account that Clover uses, to show whose it is. It lives above the
// workbench, so that switching workspace does not ask again.
export function useGitHubAccount(keys: RepositoryKeys, fetcher: Fetch) {
  const [found, setFound] = useState<{ keys: string; account: Account }>();
  const [online, setOnline] = useState(0);
  const allKeys = keys.all.join("\n");
  const account = found?.keys === allKeys ? found.account : undefined;
  const missing = !!allKeys && !account;
  useEffect(() => {
    if (!missing) return;
    const abort = new AbortController();
    withKeys(allKeys.split("\n"), (key) =>
      findAccount(key, fetcher, abort.signal),
    ).then(
      (account) => {
        if (!abort.signal.aborted) setFound({ keys: allKeys, account });
      },
      // Only a name and a picture are missing. What needs the account explains
      // the problem.
      () => {},
    );
    const retry = () => setOnline((count) => count + 1);
    addEventListener("online", retry);
    return () => {
      abort.abort();
      removeEventListener("online", retry);
    };
  }, [allKeys, missing, fetcher, online]);
  return account;
}
