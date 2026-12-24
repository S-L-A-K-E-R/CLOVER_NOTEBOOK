import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadAskedToKeep, saveAskedToKeep, type SaveCost } from "../storage";
import { askToKeep, isLow, readSpace, type Space } from "../storageSpace";

const checkEvery = 60_000;
// Browsers often don't say that space is short. After it was, keep warning until
// saving has worked for this long without making room.
const tightFor = 10 * 60_000;
// A browser that refused can change its mind, but nobody wants the question often.
const askEvery = 7 * 24 * 60 * 60_000;

// Lives above the workbench, because all workspaces share the space.
export function useStorageSpace() {
  const [space, setSpace] = useState<Space>();
  const checked = useRef(0);
  const [tight, setTight] = useState(false);
  const madeRoom = useRef(0);
  const asked = useRef(false);
  const warnings = useRef(new Set<string>());

  const refresh = useCallback(async () => {
    checked.current = Date.now();
    const next = await readSpace();
    setSpace(next);
    return next;
  }, []);
  useEffect(() => void refresh(), [refresh]);

  const askOnce = useCallback(async () => {
    if (asked.current) return;
    asked.current = true;
    if ((await readSpace())?.kept !== false) return;
    const last = await loadAskedToKeep();
    if (last && Date.now() - last < askEvery) return;
    await saveAskedToKeep(Date.now());
    await askToKeep();
    await refresh();
  }, [refresh]);

  // Call after every save. Work of the user is the moment to ask the browser to
  // keep it: a first visit that changes nothing should not meet a question.
  const saved = useCallback(
    (hasWork: boolean, cost?: SaveCost) => {
      if (cost) madeRoom.current = Date.now();
      setTight(Date.now() - madeRoom.current < tightFor);
      if (cost || Date.now() - checked.current > checkEvery) void refresh();
      if (hasWork) void askOnce().catch(() => {});
    },
    [refresh, askOnce],
  );
  const keep = useCallback(async () => {
    const kept = await askToKeep();
    await refresh();
    return kept;
  }, [refresh]);
  // Each warning appears once until Clover is opened again.
  const firstWarning = useCallback((about: "low" | SaveCost) => {
    if (warnings.current.has(about)) return false;
    // The others say more than "low", which comes with them.
    warnings.current.add(about).add("low");
    return true;
  }, []);
  const low = tight || isLow(space);
  return useMemo(
    () => ({ space, low, refresh, saved, keep, firstWarning }),
    [space, low, refresh, saved, keep, firstWarning],
  );
}
export type StorageSpace = ReturnType<typeof useStorageSpace>;
