import { plainName } from "../cppNames.ts";
import { t } from "../i18n/translate.ts";

// Explains in the words of C why a program crashed. WebAssembly's own messages,
// such as "unreachable", say nothing about the source.

// The functions that were running, innermost first. Browsers write a stack
// differently, but all of them use the names that Clang keeps in the program:
//   Chrome   at t.wasm.grow (wasm://wasm/t.wasm-0005811a:wasm-function[10]:0x29)
//   Firefox  t.wasm.grow@http://…:wasm-function[10]:0x29
//   Safari   <?>.wasm-function[grow]@[wasm code]
// A name in C++ can have spaces and brackets: List::add(int, char const*)
function callers(stack: string) {
  return stack.split("\n").flatMap((line) => {
    const name =
      /wasm-function\[(?!\d+\])(.+)\]@/.exec(line)?.[1] ??
      /wasm-function\[(?!\d+\])([^\]]+)\]/.exec(line)?.[1] ??
      (/wasm/.test(line)
        ? (/^\s*at (.+) \([^()]*\)$/.exec(line)?.[1] ??
          /^(.+?)@[a-z-]+:/.exec(line)?.[1])
        : undefined);
    if (!name) return [];
    const plain = name.replace(/^.*?\.wasm\./, "");
    return [plain === "__original_main" ? "main" : plain];
  });
}

export function explainCrash(error: unknown, notebook = false) {
  // From code that runs before main, where nothing can catch it.
  if ("Exception" in WebAssembly && error instanceof WebAssembly.Exception)
    return t(
      "An exception left the constructor of a global variable, before main started. Nothing can catch it there.",
    );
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
  const own = stack
    .map(plainName)
    .find((name) => !/^(std::|__cxa_|operator (new|delete))/.test(name));
  const known = own && !own.startsWith("_") && !(notebook && own === "main");
  const name = known ? own : undefined;
  const repeating = stack.length >= 8 && new Set(stack.slice(0, 8)).size <= 2;
  if (tooDeep || (/out of bounds/.test(message) && repeating))
    return name
      ? t(
          "Out of stack space in {name}(). A function probably keeps calling itself.",
          { name },
        )
      : t("Out of stack space. A function probably keeps calling itself.");
  if (
    stack[0] === "abort" &&
    stack.some((name) => /^std::(__)?terminate\(/.test(name))
  )
    return t("The program stopped, because nothing caught an exception.");
  if (stack[0] === "abort")
    return t("The program stopped itself with abort() or a failed assert().");
  if (/table|null function|signature|indirect call/i.test(message))
    return name
      ? t(
          "Invalid function pointer called in {name}(). It is null or its type does not match the function.",
          { name },
        )
      : t(
          "Invalid function pointer called. It is null or its type does not match the function.",
        );
  if (/out of bounds/.test(message))
    return name
      ? t(
          "Invalid memory access in {name}(). Check pointers and array indexes.",
          { name },
        )
      : t("Invalid memory access. Check pointers and array indexes.");
  if (/divi(de|sion) by zero/.test(message))
    return name
      ? t("Division by zero in {name}().", { name })
      : t("Division by zero.");
  if (/unreachable/.test(message))
    return name
      ? t(
          "The program reached a point that should be impossible in {name}(). A function may lack a return, or the code has undefined behavior.",
          { name },
        )
      : t(
          "The program reached a point that should be impossible. A function may lack a return, or the code has undefined behavior.",
        );
  return name
    ? t("The program crashed in {name}(): {message}", { name, message })
    : t("The program crashed: {message}", { message });
}
