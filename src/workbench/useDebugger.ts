import { useEffect, useRef, useState } from "react";
import { t } from "../i18n/translate";
import type { Doc, Workspace } from "../model";
import type { Notify } from "../notice";
import type { DebugStart, Go, Look } from "../runtime/debugger/protocol";
import type { Runner } from "../runtime/useRunner";

/** A mark beside a line of a file, where the debugger stops. */
export type Mark = { line: number; condition?: string };
type Marks = Record<string, Mark[]>;

const storageKey = "clover.breakpoints";
// Marks of files that are gone are dropped, oldest first.
const mostFiles = 300;

// By the id of a file, because its name can change. They are not part of the
// workspace: they say nothing about the code, and others should not get them.
function savedMarks(): Marks {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(
      Object.entries(saved).filter(
        ([, marks]) =>
          Array.isArray(marks) &&
          marks.every(
            (mark) =>
              Number.isInteger(mark?.line) &&
              ["string", "undefined"].includes(typeof mark.condition),
          ),
      ),
    );
  } catch {
    return {};
  }
}
function saveMarks(marks: Marks) {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify(
        Object.fromEntries(Object.entries(marks).slice(-mostFiles)),
      ),
    );
  } catch {
    // Without storage they last until the page closes.
  }
}

/** What the runner needs before the rest of the debugger can exist. */
export function useBreakpoints(files: Doc[]) {
  const [marks, setMarks] = useState(savedMarks);
  const [watches, setWatches] = useState<string[]>([]);
  const [opened, setOpened] = useState<string[]>([]);
  useEffect(() => saveMarks(marks), [marks]);
  const breakpoints = files.flatMap(({ id, name, cells }) =>
    cells ? [] : (marks[id] ?? []).map((mark) => ({ file: name, ...mark })),
  );
  const start = (): DebugStart => ({
    breakpoints,
    look: { frame: 0, opened, watches },
  });
  return {
    marks,
    setMarks,
    watches,
    setWatches,
    opened,
    setOpened,
    breakpoints,
    start,
  };
}

export type Debugger = ReturnType<typeof useDebugger>;
export function useDebugger({
  kept,
  runner,
  workspace,
  file,
  notify,
  show,
  openFile,
}: {
  kept: ReturnType<typeof useBreakpoints>;
  runner: Runner;
  workspace: Workspace;
  file?: Doc;
  notify: Notify;
  // Shows the panel, the first time a program stops.
  show: () => void;
  openFile: (file: Doc) => void;
}) {
  const { marks, setMarks, watches, opened, breakpoints } = kept;
  const { debugging } = runner;
  const stopped = debugging?.stopped;
  // Asks the program again when what to show changes.
  const look = (change: Partial<Look>) =>
    runner.debug({
      look: {
        thread: stopped?.thread,
        frame: stopped?.frame ?? 0,
        opened,
        watches,
        ...change,
      },
    });
  const list = JSON.stringify(breakpoints);
  useEffect(() => {
    if (debugging) runner.debug({ breakpoints });
  }, [list]);

  const frame = stopped?.threads.find(({ id }) => id === stopped.thread)
    ?.frames[stopped.frame];
  const place =
    frame && workspace.files.find(({ name }) => name === frame.file);
  const isOpen = place && place.id === file?.id;
  // The lines only fit the text that was built.
  const isCurrent =
    !!place && debugging?.sources.get(place.name) === place.source;
  const shown = useRef(false);
  useEffect(() => {
    if (!debugging) shown.current = false;
  }, [debugging]);
  useEffect(() => {
    if (!stopped) return;
    if (!shown.current) show();
    shown.current = true;
    if (place && !isOpen) openFile(place);
  }, [stopped]);

  const hinted = useRef(false);
  function change(id: string, next: Mark[]) {
    setMarks((before) => {
      const { [id]: _, ...others } = before;
      return next.length ? { ...others, [id]: next } : others;
    });
  }
  function toggle(id: string, line: number) {
    const own = marks[id] ?? [];
    if (own.some((mark) => mark.line === line))
      return change(
        id,
        own.filter((mark) => mark.line !== line),
      );
    change(
      id,
      [...own, { line }].sort((one, two) => one.line - two.line),
    );
    if (!debugging && !hinted.current) {
      hinted.current = true;
      notify(t("Start the debugger with the bug beside Run to stop here."));
    }
  }
  return {
    active: !!debugging,
    stopped,
    frame,
    // The line to light up in the open file.
    line: isOpen && isCurrent ? frame?.line : undefined,
    outdated: !!place && !isCurrent,
    marks,
    toggle,
    change,
    setCondition(id: string, line: number, condition: string) {
      change(
        id,
        (marks[id] ?? []).map((mark) =>
          mark.line === line
            ? { line, ...(condition.trim() ? { condition } : {}) }
            : mark,
        ),
      );
    },
    clear() {
      const own = new Set(workspace.files.map(({ id }) => id));
      setMarks((before) =>
        Object.fromEntries(
          Object.entries(before).filter(([id]) => !own.has(id)),
        ),
      );
    },
    go: (go: Go) => stopped && runner.debug({ go }),
    pause: () => runner.debug({ pause: true }),
    choose: (thread: number, index: number) => look({ thread, frame: index }),
    opened,
    toggleRow(path: string) {
      const next = opened.includes(path)
        ? opened.filter((other) => other !== path)
        : [...opened.slice(-200), path];
      kept.setOpened(next);
      look({ opened: next });
    },
    watches,
    setWatches(next: string[]) {
      kept.setWatches(next);
      look({ watches: next });
    },
  };
}
