// What the page and a program in the debugger tell each other.
export type Breakpoint = { file: string; line: number; condition?: string };
export type Go = "on" | "over" | "into" | "out";
/** What the page shows of a stopped program. */
export type Look = {
  thread?: number;
  // 0 is the function that stopped, 1 the one that called it.
  frame: number;
  // The rows that are open, by their path.
  opened: string[];
  watches: string[];
};
export type DebugStart = { breakpoints: Breakpoint[]; look: Look };
export type DebugCommand = {
  breakpoints?: Breakpoint[];
  look?: Look;
  go?: Go;
  // Stops at the next line, wherever that is.
  pause?: boolean;
};

export type Row = {
  name: string;
  type: string;
  value: string;
  // Why there is no value.
  problem?: string;
  path: string;
  inside: boolean;
  rows?: Row[];
};
export type StackFrame = { name: string; file: string; line: number };
export type Stopped = {
  reason: "start" | "breakpoint" | "step" | "pause" | "crash";
  // Why it crashed, or what is wrong with the condition of the breakpoint.
  message?: string;
  threads: { id: number; frames: StackFrame[]; hidden: number }[];
  // The thread that stopped, and what is on show.
  current: number;
  thread: number;
  frame: number;
  variables: Row[];
  globals: Row[];
  watches: Row[];
};
