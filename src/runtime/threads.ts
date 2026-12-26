import { t } from "../i18n/translate.ts";

// The threads of a C++ program, which take turns on the one thread that the
// page has. scripts/threads.cpp decides whose turn it is. Here is what only
// JavaScript can do: leave a thread in the middle and go on with it later.
type Exports = WebAssembly.Exports & {
  __stack_pointer: WebAssembly.Global<"i32">;
  __tls_base?: WebAssembly.Global<"i32">;
  clover_thread_next: (asking: number) => number;
  clover_thread_stuck: () => void;
  clover_thread_pause: () => number;
  clover_thread_continue: (thread: number) => void;
  clover_thread_count: () => number;
  clover_thread_run: (thread: number) => void;
};
/** WebAssembly's stack switching, where the browser has it. */
export type StackSwitching = {
  Suspending: new (
    fn: (...args: number[]) => unknown,
  ) => WebAssembly.ImportValue;
  promising: (fn: unknown) => (...args: number[]) => Promise<unknown>;
};

/**
 * Makes the place of the thread_local variables one that can change, so that
 * each thread has its own. The linker fixes it for programs on one thread.
 */
export function withOwnLocals(
  bytes: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> {
  let at = 8;
  const number = () => {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[at++];
      value += (byte & 127) * 2 ** shift;
      if (byte < 128) return value;
    }
  };
  const globals: number[] = [];
  while (at < bytes.length) {
    const section = bytes[at++];
    const end = number() + at;
    if (section === 6)
      for (let left = number(); left; left--) {
        at++;
        globals.push(at++);
        // Each starts with one constant: its instruction, a number and the end.
        at++;
        while (bytes[at++] > 127);
        at++;
      }
    if (section === 7)
      for (let left = number(); left; left--) {
        const length = number();
        const name = new TextDecoder().decode(bytes.subarray(at, at + length));
        at += length;
        const kind = bytes[at++];
        const index = number();
        if (kind === 3 && name === "__tls_base") {
          const changed = bytes.slice();
          changed[globals[index]] = 1;
          return changed;
        }
      }
    at = end;
  }
  return bytes;
}

export function threads(
  exports: () => WebAssembly.Exports,
  switching?: StackSwitching,
  /** Hears which thread goes on. The main one is 0. */
  hear: (thread: number) => void = () => {},
  /** Hears which thread ended. */
  hearEnd: (thread: number) => void = () => {},
) {
  const program = () => exports() as Exports;
  // The first one that waits, because no other runs before.
  let main: number | undefined;
  const turn = (thread: number) => hear(thread === main ? 0 : thread);
  // Threads that did not start yet, and those that wait for their turn.
  const fresh = new Map<number, { stack: number; local: number }>();
  const paused = new Map<number, () => void>();
  // False while all threads wait.
  let running = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let outside = 0;
  let over = false;
  let breath = 0;
  let fail: (error: unknown) => void;
  const failure = new Promise<never>((_, reject) => (fail = reject));
  failure.catch(() => {});

  function restore(stack: number, local: number | undefined) {
    program().__stack_pointer.value = stack;
    if (local !== undefined && program().__tls_base)
      program().__tls_base!.value = local;
  }
  function pause(thread: number) {
    const stack = program().__stack_pointer.value;
    const local = program().__tls_base?.value;
    return new Promise<void>((resolve) =>
      paused.set(thread, () => {
        restore(stack, local);
        resolve();
      }),
    );
  }
  function start(thread: number) {
    const { stack, local } = fresh.get(thread)!;
    fresh.delete(thread);
    restore(stack, local);
    switching!
      .promising(program().clover_thread_run)(thread)
      .then(
        () => {
          hearEnd(thread);
          next();
        },
        (error) => fail(error),
      );
  }
  // Goes on with whoever has the next turn.
  function next() {
    running = false;
    if (over) return;
    // Threads that only take turns would keep the messages of the page waiting,
    // such as input.
    const now = performance.now();
    if (now - breath > 100) {
      breath = now;
      timer = setTimeout(next);
      return;
    }
    try {
      const answer = program().clover_thread_next(0);
      if (answer >= 0) {
        running = true;
        turn(answer);
        const go = paused.get(answer);
        paused.delete(answer);
        if (go) go();
        // Not inside the thread that waits now, because a hundred of them, each
        // inside the one before, are too much for Firefox.
        else queueMicrotask(() => start(answer));
      } else if (answer > -Infinity) timer = setTimeout(next, -1 - answer);
      else if (!outside) program().clover_thread_stuck();
    } catch (error) {
      fail(error);
    }
  }

  // Without stack switching, a waiting thread can only start others, which then
  // run to their end.
  let inside = 0;
  let turns = 0;
  function waitInside(thread: number) {
    for (;;) {
      const answer = program().clover_thread_next(thread);
      // A thread that asks again and again waits for one that can't go on.
      if (answer === thread && !(inside && ++turns > 10000)) {
        turn(thread);
        return;
      }
      if (answer >= 0 && answer !== thread) {
        turns = 0;
        inside++;
        const stack = program().__stack_pointer.value;
        const local = program().__tls_base?.value;
        const own = fresh.get(answer)!;
        fresh.delete(answer);
        turn(answer);
        restore(own.stack, own.local);
        program().clover_thread_run(answer);
        hearEnd(answer);
        restore(stack, local);
        inside--;
      } else if (answer > -Infinity && answer < 0) {
        const end = performance.now() - 1 - answer;
        while (performance.now() < end);
      } else
        throw Error(
          t(
            "The threads of this program wait for each other, which this browser does not support yet. Update the browser, or use a recent Chrome, Edge or Firefox.",
          ),
        );
    }
  }

  const suspending = (fn: (...args: number[]) => unknown) =>
    switching ? new switching.Suspending(fn) : fn;
  return {
    imports: {
      thread_start: (thread: number, stack: number, local: number) => {
        fresh.set(thread, { stack, local });
      },
      thread_wait: suspending((thread) => {
        main ??= thread;
        if (!switching) return waitInside(thread);
        const goesOn = pause(thread);
        next();
        return goesOn;
      }),
      thread_exit: suspending((thread) => {
        main ??= thread;
        if (!switching)
          throw Error(
            t("This browser cannot end a thread early. Update the browser."),
          );
        hearEnd(thread);
        next();
        return new Promise(() => {});
      }),
    },
    /** Lets other threads run while this one waits for something outside. */
    async meanwhile<Value>(result: Promise<Value>): Promise<Value> {
      const count = exports().clover_thread_count as (() => number) | undefined;
      if (!switching || !count || count() < 2) return result;
      const thread = program().clover_thread_pause();
      main ??= thread;
      const goesOn = pause(thread);
      outside++;
      const settled = () => {
        outside--;
        program().clover_thread_continue(thread);
        if (running) return;
        clearTimeout(timer);
        next();
      };
      result.then(settled, settled);
      next();
      await goesOn;
      return result;
    },
    /** Runs the program until its main function ends or a thread fails. */
    async run(start: () => void) {
      try {
        if (switching)
          await Promise.race([switching.promising(start)(), failure]);
        else start();
      } finally {
        over = true;
        clearTimeout(timer);
      }
    },
  };
}
