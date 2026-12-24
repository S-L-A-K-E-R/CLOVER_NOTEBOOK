// The parameters of calls in C++. One name can stand for many functions there,
// so Clang says which ones fit the arguments that are already written.
import type { Tree } from "@lezer/common";
import type { Suggest } from "./completion.ts";
import type { Signature } from "./signatures.ts";

export type Overload = {
  name: string;
  result: string;
  parameters: Signature[1];
};

export type Arguments = {
  // Where "(" or "{" is, and the name before it.
  open: number;
  callee: string;
  // What has the parameters, and where its name is: the type in "Point p(1)".
  owner: string;
  name: number;
  // Whether the name stands alone, without an object or a namespace.
  plain: boolean;
  // Where each argument starts, right after "(" or a comma.
  starts: number[];
  // The one with the position, or -1 when it is on the name.
  active: number;
};

const skipped = new Set(
  "String RawString CharLiteral Char LineComment BlockComment SystemLibString TemplateArgumentList".split(
    " ",
  ),
);
const notCalls = new Set(
  "if while for switch return sizeof alignof alignas catch decltype noexcept static_assert typeid typeof requires throw new delete co_return co_await co_yield case else do operator and or not asm".split(
    " ",
  ),
);
const farthest = 20_000;

/** The call around a position, also while its last bracket is missing. */
export function argumentsAt(
  tree: Tree,
  source: string,
  pos: number,
  onName = false,
): Arguments | undefined {
  // Text and template arguments can contain brackets and commas of their own.
  function skip(at: number) {
    let found;
    for (
      let node: ReturnType<Tree["resolveInner"]> | null = tree.resolveInner(
        at,
        1,
      );
      node;
      node = node.parent
    )
      if (skipped.has(node.name) && !(node.from < pos && pos < node.to))
        found = node;
    return found;
  }
  function called(open: number) {
    // Not the start of a block or of a structure
    if (
      source[open] === "{" &&
      tree.resolveInner(open, 1).parent?.name !== "InitializerList"
    )
      return;
    let end = open;
    while (/\s/.test(source[end - 1] ?? "")) end--;
    // big<int>(…) and std::vector<int>{…}
    if (source[end - 1] === ">") {
      const list = skip(end - 1);
      if (!list) return;
      end = list.from;
      while (/\s/.test(source[end - 1] ?? "")) end--;
    }
    // A call can also be of what a call or an element gave.
    if (/[)\]]/.test(source[end - 1] ?? "") && source[open] === "(")
      return { callee: "", owner: "", name: end, plain: false };
    const callee = /[A-Za-z_]\w*$/.exec(source.slice(0, end))?.[0];
    if (!callee || notCalls.has(callee)) return;
    let name = end - callee.length;
    let owner = callee;
    let type = name;
    while (/\s/.test(source[type - 1] ?? "")) type--;
    if (type < name) {
      if (source[type - 1] === ">") type = skip(type - 1)?.from ?? type;
      const word = /[A-Za-z_]\w*$/.exec(source.slice(0, type))?.[0];
      if (word && !notCalls.has(word)) {
        owner = word;
        name = type - word.length;
      }
    }
    return {
      callee,
      owner,
      name,
      plain: !/(\.|->|(?<!\bstd)::)\s*$/.test(
        source.slice(Math.max(0, name - 80), name),
      ),
    };
  }
  function within(open: number, named: boolean): Arguments | undefined {
    const call = called(open);
    if (!call) return;
    const starts = [open + 1];
    let depth = 0;
    let active = 0;
    for (let i = open + 1; i < source.length && i < open + farthest; i++) {
      if (!/[,(){}[\];<]/.test(source[i])) continue;
      const node = skip(i);
      if (node) {
        i = Math.max(i, node.to - 1);
        continue;
      }
      if (/[([{]/.test(source[i])) depth++;
      else if (/[)\]}]/.test(source[i])) {
        if (!depth--) break;
      } else if (depth) continue;
      else if (source[i] === ";") break;
      else if (source[i] === ",") {
        starts.push(i + 1);
        if (i < pos) active++;
      }
    }
    return { open, ...call, starts, active: named ? -1 : active };
  }

  if (onName) {
    const word = /^\w*/.exec(source.slice(pos))![0];
    let end = pos + word.length;
    if (/\w/.test(source[end - 1] ?? "")) {
      if (source[end] === "<") end = skip(end)?.to ?? end;
      while (source[end] === " ") end++;
      if (/[({]/.test(source[end] ?? "")) {
        const call = within(end, true);
        if (call) return call;
      }
    }
  }
  let depth = 0;
  for (let i = pos - 1; i >= 0 && i > pos - farthest; i--) {
    if (!/[(){}[\];>"'/]/.test(source[i])) continue;
    const node = skip(i);
    if (node) {
      i = Math.min(i, node.from);
      continue;
    }
    if (/[)\]}]/.test(source[i])) depth++;
    else if (/[([{]/.test(source[i])) {
      if (depth) {
        depth--;
        continue;
      }
      const call = source[i] === "[" ? undefined : within(i, false);
      if (call) return call;
      // The start of a block, such as the body of a lambda
      if (source[i] === "{") return;
    } else if (source[i] === ";" && !depth) return;
  }
}

const clean = (text: string) =>
  text
    .replace(/\bstd::__\w+::/g, "std::")
    .replace(/\s*\b(_Nonnull|_Nullable|_Null_unspecified|__restrict)\b/g, "")
    .replace(/([*&]) (?=[\w.])/g, "$1")
    .trim();

/** The name in "const char *text = nullptr", if there is one. */
export function parameterName(display: string) {
  const text = display.replace(/\s=\s.*$/s, "").replace(/(\[\w*\])+$/, "");
  const callable = /\(\s*[*&]+\s*(\w+)\s*\)/.exec(text);
  if (callable) return callable[1];
  const match = /^(.*[\s*&.])([A-Za-z_]\w*)$/s.exec(text);
  if (!match) return "";
  const [, type, name] = match;
  const words = type.replace(
    /\b(const|volatile|struct|class|enum|typename)\b/g,
    "",
  );
  if (!words.trim()) return "";
  return /^(int|char|long|short|double|float|bool|signed|unsigned|const|volatile|auto)$/.test(
    name,
  )
    ? ""
    : name;
}
const slot = (display: string): [string, string] => [
  clean(display),
  parameterName(clean(display)),
];

/** Reads the "OVERLOAD:" lines that Clang prints inside of a call, best first. */
export function readOverloads(output: string): Overload[] {
  const found = new Map<string, Overload>();
  for (const row of output.split("\n")) {
    const match = /^OVERLOAD: (?:\[#(.*?)#\])?(.*)$/.exec(row);
    if (!match) continue;
    const [, result = "", shown] = match;
    // The name can be operator().
    const open = shown.startsWith("operator()")
      ? "operator()".length
      : shown.search(/[({]/);
    if (open < 0) continue;
    const inside = shown.slice(open + 1, -1).replace(/<#|#>/g, "");
    const overload = {
      name: shown.slice(0, open),
      result: clean(result),
      parameters: split(inside).map(slot),
    };
    found.set(JSON.stringify(overload), overload);
  }
  return [...found.values()];
}

// Commas also separate the arguments of templates and functions in a type.
function split(text: string) {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (/[<({[]/.test(text[i])) depth++;
    else if (/[)}\]]/.test(text[i]) || (text[i] === ">" && text[i - 1] !== "-"))
      depth--;
    else if (text[i] === "," && !depth) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * Those lines leave out every parameter that has a default. The lines for the
 * name itself have them.
 */
export function withDefaults(
  overloads: Overload[],
  output: string,
  name: string,
): Overload[] {
  const known = new Map<string, Overload["parameters"]>();
  for (const row of output.split("\n")) {
    if (!row.startsWith("COMPLETION: " + name)) continue;
    const match =
      /^COMPLETION: (\w+)(?:<.*?>)?(?: \([^)]*\))? : (?:\[#.*?#\])?[^(]*\((.*)\)(?:\[#.*#\])*$/.exec(
        row,
      );
    if (match?.[1] !== name) continue;
    const at = match[2].indexOf("{#");
    const read = (text: string) =>
      split(text.replace(/<#|#>|\{#|#\}/g, "")).map(slot);
    const needed = read(at < 0 ? match[2] : match[2].slice(0, at));
    known.set(JSON.stringify(needed), read(match[2]));
  }
  return overloads.map((overload) => ({
    ...overload,
    parameters:
      known.get(JSON.stringify(overload.parameters)) ?? overload.parameters,
  }));
}

type Asked = {
  // What was written before this argument, which decides what still fits.
  before: string;
  overloads?: Overload[];
  failed?: number;
};
// Clang can be busy with a program that runs.
const askAgain = 2000;

/** Remembers what Clang said about the call that is being written. */
export class OverloadHelp {
  private call = "";
  private byArgument = new Map<number, Asked>();
  private latest: Overload[] = [];
  // Whether Clang has yet to answer about the argument asked for last.
  waiting = false;
  private names?: Promise<string>;

  /**
   * What is known now about the call. `changed` runs once there is more.
   * `argument` is the one whose alternatives count.
   */
  at(
    source: string,
    call: Arguments,
    argument: number,
    scope: string,
    ask: Suggest,
    changed: () => void,
  ): Overload[] {
    const key = scope + "\n" + source.slice(0, call.open + 1);
    if (this.call !== key) {
      this.call = key;
      this.byArgument.clear();
      this.latest = [];
      this.names = undefined;
    }
    const start = call.starts[argument];
    const before = source.slice(call.open, start);
    let asked = this.byArgument.get(argument);
    if (
      asked?.before !== before ||
      (asked.failed && Date.now() - asked.failed > askAgain)
    ) {
      asked = { before };
      this.byArgument.set(argument, asked);
      const entry = asked;
      void this.ask(source, start, call, ask).then((overloads) => {
        if (overloads.length) entry.overloads = overloads;
        else entry.failed = Date.now();
        if (this.byArgument.get(argument) !== entry) return;
        if (overloads.length) this.latest = overloads;
        changed();
      });
    }
    this.waiting = !asked.overloads && !asked.failed;
    // Until Clang answered, those of the previous argument still help.
    return asked.overloads ?? (asked.failed ? [] : this.latest);
  }

  private async ask(
    source: string,
    start: number,
    { owner, name }: Arguments,
    ask: Suggest,
  ) {
    const overloads = readOverloads(await ask(source, start, "parameters"));
    if (!overloads.length) return [];
    this.names ??= owner
      ? ask(source, name, "parameters")
      : Promise.resolve("");
    const names = await this.names;
    if (!names) this.names = undefined;
    return withDefaults(overloads, names, owner);
  }
}
