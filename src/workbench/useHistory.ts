import {
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  record,
  takeSnapshots,
  type Cause,
  type HistoryStep,
} from "../history";
import type { Doc, Workspace } from "../model";

// Shorter than autosave's delay, so an edit and its line are saved together.
const typingPause = 150;

// Compares each state of the workspace with the last one and records what
// happened, so that every way of changing a file ends up in History.
export function useHistory(
  workspace: Workspace,
  setWorkspace: Dispatch<SetStateAction<Workspace>>,
  initial: HistoryStep[],
) {
  const [steps, setSteps] = useState(initial);
  const { files } = workspace;
  const live = useRef(files);
  live.current = files;
  // Everything up to `files` is recorded in `steps`.
  const recorded = useRef({ files, steps: initial });
  // Tied to the state it led to, so it can't be blamed for a later change.
  const [causes] = useState(() => new WeakMap<Doc[], Cause>());

  function store(next: HistoryStep[]) {
    recorded.current = { files: live.current, steps: next };
    setSteps(next);
    return next;
  }
  // Records pending typing now and returns the up-to-date list.
  const flush = () =>
    store(
      record(
        recorded.current.steps,
        recorded.current.files,
        live.current,
        causes.get(live.current),
      ),
    );

  // Before the next paint, so a deletion is never saved without its copy.
  useLayoutEffect(() => {
    const before = recorded.current.files;
    if (files === before) return;
    const typing =
      !causes.has(files) &&
      files.length === before.length &&
      files.every((f, i) => f.id === before[i].id && f.name === before[i].name);
    if (!typing) return void flush();
    const timer = window.setTimeout(flush, typingPause);
    return () => clearTimeout(timer);
  }, [files]);

  return {
    steps,
    flush,
    snapshot: (files: Doc[]) => store(takeSnapshots(flush(), files)),
    clear: () => {
      flush();
      store([]);
    },
    // A setWorkspace that says why it changes files.
    because(cause: Cause): Dispatch<SetStateAction<Workspace>> {
      return (change) => {
        flush();
        setWorkspace((old) => {
          const next = typeof change === "function" ? change(old) : change;
          if (next.files !== old.files) causes.set(next.files, cause);
          return next;
        });
      };
    },
  };
}
export type History = ReturnType<typeof useHistory>;
