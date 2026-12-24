import { useEffect, useState } from "react";
import type { Doc } from "../model";
import type { Values } from "./watch";
import { t } from "../i18n/translate.ts";

export type WatchState = {
  enabled: boolean;
  expressions: string[];
  current?: Values;
  previous?: Values;
  notice?: string;
  stale?: boolean;
  sequence: number;
};
const empty: WatchState = { enabled: false, expressions: [], sequence: 0 };

// Keep captured values out of autosave, files and exports. A background run
// belongs to its original document even if the user switches tabs.
export function useWatches(active: string, files: Doc[]) {
  const [byId, set] = useState(new Map<string, WatchState>());
  useEffect(() => {
    const ids = new Set(files.map((f) => f.id));
    if ([...byId.keys()].some((id) => !ids.has(id)))
      set((prev) => new Map([...prev].filter(([id]) => ids.has(id))));
  }, [files, byId]);
  function update(id: string, patch: (old: WatchState) => Partial<WatchState>) {
    set((prev) => {
      const old = prev.get(id) ?? empty;
      return new Map(prev).set(id, { ...old, ...patch(old) });
    });
  }
  return {
    active: byId.get(active) ?? empty,
    enabled: (id: string) => !!byId.get(id)?.enabled,
    configure: (patch: Pick<WatchState, "enabled" | "expressions">) =>
      update(active, (old) => ({
        ...patch,
        ...(!patch.enabled && old.current
          ? {
              stale: true,
              notice: t("Capture was turned off. Run to refresh."),
            }
          : {}),
      })),
    message: (id: string, notice: string) =>
      update(id, () => ({ notice, stale: true })),
    skip(id: string, notice: string) {
      if (byId.get(id)?.current) update(id, () => ({ stale: true, notice }));
    },
    clear(id: string) {
      if (byId.has(id))
        update(id, () => ({
          current: undefined,
          previous: undefined,
          notice: undefined,
          stale: false,
          sequence: 0,
        }));
    },
    record: (id: string, current: Values) =>
      update(id, (old) => ({
        current,
        previous: old.current,
        sequence: old.sequence + 1,
        notice: undefined,
        stale: false,
      })),
  };
}
