import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Notify } from "../notice";
import { err } from "../runtime/protocol";
import type { Runner } from "../runtime/useRunner";
import { deleteLibrary, loadLibraries, saveLibrary } from "../storage";
import { forgetCompiled } from "../runtime/userLibraries";
import { libraryId, type UserLibrary } from "../userLibraries/library";
import { headerDocs } from "../userLibraries/use";
import { t } from "../i18n/translate.ts";

const channelName = "clover-libraries";
const byName = (list: UserLibrary[]) =>
  [...list].sort((a, b) => (libraryId(a) < libraryId(b) ? -1 : 1));

// The libraries that the user added. They live above the workbench, because every
// workspace can use them.
export function useUserLibraries() {
  const [list, setList] = useState<UserLibrary[]>([]);
  const channel = useRef<BroadcastChannel>(undefined);
  const load = useCallback(
    () =>
      loadLibraries().then(
        (saved) => {
          setList(byName(saved));
          return forgetCompiled(saved);
        },
        () => {},
      ),
    [],
  );
  useEffect(() => {
    void load();
    // Another tab added or removed one.
    const opened = (channel.current = new BroadcastChannel(channelName));
    opened.onmessage = () => void load();
    return () => opened.close();
  }, [load]);
  // Resolves to false if the browser could not remember the change.
  async function remember(change: Promise<void>) {
    try {
      await change;
    } catch {
      return false;
    }
    channel.current?.postMessage("changed");
    void loadLibraries().then(forgetCompiled, () => {});
    return true;
  }
  return {
    list,
    // Replaces one with the same name.
    add(library: UserLibrary) {
      setList((old) =>
        byName([
          ...old.filter((other) => libraryId(other) !== libraryId(library)),
          library,
        ]),
      );
      return remember(saveLibrary(library));
    },
    remove(library: UserLibrary) {
      setList((old) =>
        old.filter((other) => libraryId(other) !== libraryId(library)),
      );
      return remember(deleteLibrary(library));
    },
  };
}
export type UserLibraries = ReturnType<typeof useUserLibraries>;

// What the editor reads beside the files of the workspace.
export const useHeaderDocs = (libraries: UserLibrary[]) =>
  useMemo(
    // The first library that has a header wins, and the last document does.
    () => libraries.toReversed().flatMap(headerDocs),
    [libraries],
  );

export type LibraryState = "checking" | "works" | { errors: string };

// Whether each library compiles, as far as that was tried since the workspace
// opened.
export function useLibraryChecks(runner: Runner, notify: Notify) {
  const [states, setStates] = useState(new Map<string, LibraryState>());
  const set = ({ key }: UserLibrary, state?: LibraryState) =>
    setStates((old) => {
      const next = new Map(old);
      if (state) next.set(key, state);
      else next.delete(key);
      return next;
    });
  async function check(library: UserLibrary) {
    if (runner.busy)
      return notify(t("Finish or stop the current run first."), "hint");
    set(library, "checking");
    try {
      const errors = await runner.tryLibrary(library);
      set(
        library,
        errors === undefined ? undefined : errors ? { errors } : "works",
      );
    } catch (error) {
      set(library, { errors: err(error) });
    }
  }
  return { states, check };
}
