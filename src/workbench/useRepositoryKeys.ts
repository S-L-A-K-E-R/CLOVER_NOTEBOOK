import { useEffect, useState } from "react";
import { signedInKey } from "../sync/github";
import { loadRepositoryKeys, saveRepositoryKeys } from "../storage";

// The keys that open repositories. They live above the workbench, like the sync
// connection, so that switching workspace keeps them.
export function useRepositoryKeys(syncKey?: string, signedIn = false) {
  const [own, setOwn] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadRepositoryKeys()
      .then(
        (saved) => setOwn(saved ?? []),
        () => {},
      )
      .finally(() => setReady(true));
  }, []);
  // Resolves to false if the browser could not remember the change.
  async function change(next: string[]) {
    const remembered = await saveRepositoryKeys(next).then(
      () => true,
      () => false,
    );
    setOwn(next);
    return remembered;
  }
  return {
    // Whether the saved keys have been read.
    ready,
    // The key for sync also works for any repository it was given.
    all: [
      ...new Set([
        ...(signedIn ? [signedInKey] : []),
        ...own,
        ...(syncKey && syncKey !== signedInKey ? [syncKey] : []),
      ]),
    ],
    hasOwn: own.length > 0,
    add: (key: string) => change([key, ...own.filter((k) => k !== key)]),
    forget: () => change([]),
  };
}
export type RepositoryKeys = ReturnType<typeof useRepositoryKeys>;
