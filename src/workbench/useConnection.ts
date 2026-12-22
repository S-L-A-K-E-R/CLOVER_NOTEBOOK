import { useEffect, useState } from "react";
import { loadConnection, saveConnection } from "../storage";
import type { Connection } from "../sync/github";

const lockName = "clover-github-sync";
// Getting the lock later than this means another tab was using it.
const reloadWait = 3000;

// Holds the GitHub connection for as long as this browser tab is open. It lives
// above the workbench, which starts over when the user switches workspace.
export function useConnection() {
  const [connection, setConnection] = useState<Connection>();
  // Only one tab syncs. Tabs share their storage, so a second one would keep
  // saving over the first.
  const [turn, setTurn] = useState<"waiting" | "ours" | "reload">("waiting");
  useEffect(() => {
    loadConnection().then(setConnection, () => {});
    const asked = Date.now();
    void navigator.locks.request(lockName, () => {
      // The other tab may have saved newer work than this one shows.
      setTurn(Date.now() - asked < reloadWait ? "ours" : "reload");
      return new Promise(() => {});
    });
  }, []);
  return {
    connection,
    turn,
    // Resolves to false if the browser could not remember the change.
    async change(next?: Connection) {
      const remembered = await saveConnection(next).then(
        () => true,
        () => false,
      );
      // Only now, so that "disconnected" on screen means the key is gone.
      setConnection(next);
      return remembered;
    },
  };
}
export type ConnectionState = ReturnType<typeof useConnection>;
