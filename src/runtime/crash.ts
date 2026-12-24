import { t } from "../i18n/translate.ts";

// Explains in the words of C why a program crashed. WebAssembly's own messages,
// such as "unreachable", say nothing about the source.

// The functions that were running, innermost first. Browsers write a stack
// differently, but all of them use the names that Clang keeps in the program:
//   Chrome   at t.wasm.grow (wasm://wasm/t.wasm-0005811a:wasm-function[10]:0x29)
//   Firefox  t.wasm.grow@http://…:wasm-function[10]:0x29
//   Safari   <?>.wasm-function[grow]@[wasm code]
function callers(stack: string) {
  return stack.split("\n").flatMap((line) => {
    const name =
      /wasm-function\[(?!\d+\])([^\]]+)\]/.exec(line)?.[1] ??
      (/wasm/.test(line)
        ? /^\s*(?:at )?([\w.$:-]+)(?: \(|@)/.exec(line)?.[1]
        : undefined);
    if (!name) return [];
    const plain = name.replace(/^.*\.wasm\./, "");
    return [plain === "__original_main" ? "main" : plain];
  });
}

export function explainCrash(error: unknown, notebook = false) {
  if (!(error instanceof Error)) return String(error);
  const { message } = error;
  const stack = callers(error.stack ?? "");
  // Chrome and Safari throw a RangeError, Firefox an InternalError.
  const tooDeep = /call stack|too much recursion/i.test(message);
  if (!(error instanceof WebAssembly.RuntimeError) && !tooDeep) return message;

  // A missing main is a weak symbol, which only fails when it is called.
  if (stack[0]?.startsWith("undefined_weak:")) {
    const name = stack[0].slice("undefined_weak:".length);
    return /main/.test(name)
      ? t(
          "This program has no main function. Open the file that contains main and run it.",
        )
      : t("The program called {name}(), which is not defined.", { name });
  }
  // The cells of a notebook share a main function the user never sees.
  const known =
    stack[0] && !stack[0].startsWith("_") && !(notebook && stack[0] === "main");
  const where = known ? ` in ${stack[0]}()` : "";
  const repeating = stack.length >= 8 && new Set(stack.slice(0, 8)).size <= 2;
  if (tooDeep || (/out of bounds/.test(message) && repeating))
    return `Out of stack space${where}. A function probably keeps calling itself.`;
  if (stack[0] === "abort")
    return t("The program stopped itself with abort() or a failed assert().");
  if (/table|null function|signature|indirect call/i.test(message))
    return `Invalid function pointer called${where}. It is null or its type does not match the function.`;
  if (/out of bounds/.test(message))
    return `Invalid memory access${where}. Check pointers and array indexes.`;
  if (/divi(de|sion) by zero/.test(message)) return `Division by zero${where}.`;
  if (/unreachable/.test(message))
    return `The program reached a point that should be impossible${where}. A function may lack a return, or the code has undefined behavior.`;
  return `The program crashed${where}: ${message}`;
}
