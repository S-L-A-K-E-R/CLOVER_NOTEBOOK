// The space that the browser gives Clover for saved work, and what to do when it
// runs out. A browser may also delete everything a site saved when the computer
// itself runs low, unless it agreed to keep it.

const megabyte = 1024 * 1024;
// Every autosave writes the workspace again before the old one goes, so saving
// needs some room to work with.
export const lowSpace = 50 * megabyte;

export type Space = {
  used: number;
  left: number;
  // Whether the browser agreed never to delete the saved work by itself.
  kept: boolean;
};
export const isLow = (space?: Space) => !!space && space.left < lowSpace;

/**
 * Undefined in a browser that doesn't tell. `left` can be far too high: browsers
 * ignore how full the disk is, and Chromium reports 10 GiB whatever the limit.
 */
export async function readSpace(): Promise<Space | undefined> {
  try {
    const [{ usage, quota }, kept] = await Promise.all([
      navigator.storage.estimate(),
      navigator.storage.persisted(),
    ]);
    if (usage === undefined || quota === undefined) return;
    return { used: usage, left: Math.max(0, quota - usage), kept };
  } catch {
    return;
  }
}

/** Firefox asks the user. Other browsers decide by themselves. */
export async function askToKeep() {
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export const isFull = (error: unknown) =>
  (error as { name?: string } | null)?.name === "QuotaExceededError";

// What Clover downloaded or compiled and can get again. The shell stays, because
// Clover could not start offline without it.
const replaceable = (cache: string) =>
  cache.startsWith("clover-") && !cache.startsWith("clover-shell-");

/** Resolves to whether there was anything to remove. */
export async function makeRoom(storage = globalThis.caches) {
  try {
    const names = (await storage.keys()).filter(replaceable);
    const removed = await Promise.all(
      names.map((name) => storage.delete(name)),
    );
    return removed.includes(true);
  } catch {
    return false;
  }
}
