import type { Doc } from "../model.ts";
import { resolveInclude } from "../paths.ts";
import { cToken } from "./preprocessor.ts";
import { t } from "../i18n/translate.ts";

// Expands includes, conditions and macros while every token keeps the place it
// was written. A name inside a macro body can then be traced to its meaning.
export type Token = {
  kind: "name" | "number" | "string" | "mark" | "ghost" | "end";
  text: string;
  // The cell or file and the position of the text. Generated tokens have none.
  part: string;
  from: number;
  // Inside a condition that has no alternative branch.
  optional?: boolean;
  // Macros that already produced this token and must not expand again.
  hidden?: readonly string[];
  // Macro arguments that the expansion dropped. They still name something.
  ghosts?: Token[];
};
export type Part = { id: string; source: string };

type Macro = { parameters?: string[]; variadic?: string; body: Token[] };
type Branch = { taken: boolean; index: number; optional: boolean };

const maxTokens = 400_000;
const maxIncludes = 8;
export const placeOf = (token: Token) => token.part + ":" + token.from;

const lexed = new WeakMap<Part, { source: string; lines: Token[][] }>();
// Logical lines: a backslash joins the next line to the current one.
function lines(part: Part): Token[][] {
  const cached = lexed.get(part);
  if (cached?.source === part.source) return cached.lines;
  const result: Token[][] = [];
  let line: Token[] = [];
  for (const match of part.source.matchAll(cToken)) {
    const text = match[0];
    if (text === "\n") {
      if (line.length) result.push(line);
      line = [];
      continue;
    }
    if (/^(\/[/*]|\\\r?\n|\r)/.test(text)) continue;
    const kind = /^[a-zA-Z_]/.test(text)
      ? "name"
      : /^\.?\d/.test(text)
        ? "number"
        : /^["']/.test(text)
          ? "string"
          : "mark";
    line.push({ kind, text, part: part.id, from: match.index });
  }
  if (line.length) result.push(line);
  lexed.set(part, { source: part.source, lines: result });
  return result;
}

const isDirective = (line: Token[]) => line[0].text === "#";
const sameLine = (a: Token, b: Token) => a.from + a.text.length === b.from;

export function findHeader(
  files: Doc[],
  from: string,
  name: string,
  folders: string[],
) {
  const headers = files.filter((f) => f.name.endsWith(".h"));
  return resolveInclude(
    new Map(headers.map((f) => [f.name, f])),
    from,
    name,
    folders,
  );
}

export function includedNames(part: Part) {
  return lines(part).flatMap((line) => {
    if (!isDirective(line) || line[1]?.text !== "include") return [];
    const name = includeName(line, part.source);
    return name ? [name] : [];
  });
}
function includeName(line: Token[], source: string) {
  const text = source.slice(line[0].from).split("\n", 1)[0];
  return /include\s*[<"]([^">]+)[">]/.exec(text)?.[1];
}

// Conditions are not evaluated, because either side can be the active one.
// Each pass picks another branch, so together they read all of the code.
export function passes(parts: Part[]) {
  let most = 1;
  for (const part of parts) {
    const open: number[] = [];
    for (const line of lines(part)) {
      if (!isDirective(line)) continue;
      const keyword = line[1]?.text ?? "";
      if (/^if/.test(keyword)) open.push(1);
      else if (/^el/.test(keyword) && open.length)
        most = Math.max(most, ++open[open.length - 1]);
      else if (keyword === "endif") open.pop();
    }
  }
  return Math.min(most, 4);
}

export class Preprocessor {
  readonly files: Doc[];
  readonly pass: number;
  // Where the program finds headers, apart from its own folder.
  readonly folders: string[];
  readonly macros = new Map<string, Macro>();
  // Names joined by ## produce another name, so they cannot simply change.
  readonly pasted = new Set<string>();
  readonly included = new Map<string, number>();
  count = 0;

  constructor(files: Doc[], pass: number, folders: string[] = []) {
    this.files = files;
    this.pass = pass;
    this.folders = folders;
  }

  // `hoist` receives a header's tokens when the include sits inside a function,
  // as it does in a notebook's Code cell.
  read(part: Part, path: string, hoist?: Token[]): Token[] {
    const out: Token[] = [];
    let text: Token[] = [];
    const branches: Branch[] = [];
    const active = () => branches.every((b) => b.taken);
    const flush = () => {
      if (text.length) for (const t of this.expand(text)) out.push(t);
      text = [];
    };
    const all = lines(part);
    all.forEach((line, i) => {
      if (!isDirective(line)) {
        if (!active()) return;
        const optional = branches.some((b) => b.optional);
        for (const t of line) text.push(optional ? { ...t, optional } : t);
        return;
      }
      const keyword = line[1]?.text ?? "";
      const rest = line.slice(2);
      if (/^if/.test(keyword)) {
        const { count, guard } = this.alternatives(all, i);
        const known = this.known(keyword, rest);
        branches.push({
          index: 0,
          taken: known ?? (count === 1 || this.pass % count === 0),
          optional: count === 1 && !guard && known === undefined,
        });
        return;
      }
      const branch = branches.at(-1);
      if (/^el/.test(keyword)) {
        if (!branch) return;
        const { count } = this.alternatives(all, this.opening(all, i));
        branch.index++;
        const start = all[this.opening(all, i)];
        const known = this.known(start[1].text, start.slice(2));
        branch.taken =
          known === undefined
            ? this.pass % count === branch.index
            : !known && branch.index === 1 + (this.pass % (count - 1));
        return;
      }
      if (keyword === "endif") {
        branches.pop();
        return;
      }
      if (!active()) return;
      flush();
      if (keyword === "define") this.define(rest);
      else if (keyword === "undef" && rest[0]) this.macros.delete(rest[0].text);
      else if (keyword === "include") {
        const name = includeName(line, part.source);
        const header = name && findHeader(this.files, path, name, this.folders);
        if (header) {
          const target = hoist ?? out;
          for (const t of this.include(header)) target.push(t);
        }
      }
    });
    flush();
    return out;
  }

  private include(header: Doc) {
    const times = this.included.get(header.id) ?? 0;
    const start = lines(header).find(isDirective);
    const guarded =
      /#\s*pragma\s+once/.test(header.source) || start?.[1]?.text === "ifndef";
    if (times >= (guarded ? 1 : maxIncludes)) return [];
    this.included.set(header.id, times + 1);
    return this.read(header, header.name);
  }

  // How many branches the condition opened at `start` has, and whether it is
  // the usual guard around a header or a default value.
  private alternatives(all: Token[][], start: number) {
    let depth = 0;
    let count = 1;
    for (let i = start; i < all.length; i++) {
      if (!isDirective(all[i])) continue;
      const keyword = all[i][1]?.text ?? "";
      if (/^if/.test(keyword)) depth++;
      else if (keyword === "endif" && !--depth) break;
      else if (/^el/.test(keyword) && depth === 1) count++;
    }
    const next = all[start + 1];
    const guard =
      all[start][1].text === "ifndef" &&
      next?.[1]?.text === "define" &&
      next[2]?.text === all[start][2]?.text;
    return { count, guard };
  }
  private opening(all: Token[][], from: number) {
    let depth = 0;
    for (let i = from - 1; i >= 0; i--) {
      if (!isDirective(all[i])) continue;
      const keyword = all[i][1]?.text ?? "";
      if (keyword === "endif") depth++;
      else if (/^if/.test(keyword) && !depth--) return i;
    }
    return from;
  }
  // Only conditions with one possible answer in Clover.
  private known(keyword: string, rest: Token[]) {
    const text = rest.map((t) => t.text).join("");
    const cpp = /^(defined\(?)?__cplusplus\)?$/.test(text);
    if (keyword === "ifndef") return cpp || undefined;
    if (cpp || (keyword === "if" && text === "0")) return false;
    if (keyword === "if" && text === "1") return true;
  }

  private define(rest: Token[]) {
    const [name, open] = rest;
    if (!name) return;
    if (open?.text !== "(" || !sameLine(name, open)) {
      this.macros.set(name.text, { body: rest.slice(1) });
      return;
    }
    const close = rest.findIndex((t) => t.text === ")");
    if (close < 0) return;
    const inside = rest.slice(2, close).map((t) => t.text);
    const parameters = inside.filter((t) => /^[a-zA-Z_]/.test(t));
    // "..." reads as three marks. A name before it takes the rest instead.
    const dots = inside.includes(".");
    const named = dots && /^[a-zA-Z_]/.test(inside.at(-4) ?? "");
    const variadic = dots
      ? named
        ? parameters.pop()
        : "__VA_ARGS__"
      : undefined;
    this.macros.set(name.text, {
      parameters,
      variadic,
      body: rest.slice(close + 1),
    });
  }

  private expand(input: Token[]): Token[] {
    const out: Token[] = [];
    const stack = input.toReversed();
    while (stack.length) {
      const token = stack.pop()!;
      if (++this.count > maxTokens)
        throw Error(t("The macros in this program expand to too much code."));
      const macro =
        token.kind === "name" && !token.hidden?.includes(token.text)
          ? this.macros.get(token.text)
          : undefined;
      if (!macro) {
        out.push(token);
        continue;
      }
      let values: Token[][] = [];
      if (macro.parameters) {
        let next = stack.length - 1;
        while (stack[next]?.kind === "ghost") next--;
        if (stack[next]?.text !== "(") {
          out.push(token);
          continue;
        }
        const found = takeArguments(stack);
        if (!found) {
          out.push(token);
          continue;
        }
        values = found;
      }
      const hidden = [...(token.hidden ?? []), token.text];
      const body = this.substitute(macro, values);
      for (const t of body.toReversed())
        stack.push({
          ...t,
          hidden: t.hidden ? [...t.hidden, ...hidden] : hidden,
          optional: t.optional || token.optional,
        });
    }
    return out;
  }

  private substitute(macro: Macro, values: Token[][]): Token[] {
    const { parameters = [], variadic, body } = macro;
    const named = new Map(parameters.map((p, i) => [p, values[i] ?? []]));
    if (variadic) {
      const rest = values.slice(parameters.length);
      const comma: Token = { kind: "mark", text: ",", part: "", from: -1 };
      named.set(
        variadic,
        rest.flatMap((v, i) => (i ? [comma, ...v] : v)),
      );
    }
    const used = new Set<string>();
    const out: Token[] = [];
    for (let i = 0; i < body.length; i++) {
      const token = body[i];
      const next = body[i + 1];
      if (token.text === "#" && macro.parameters && named.has(next?.text)) {
        out.push({ kind: "string", text: '""', part: "", from: -1 });
        i++;
        continue;
      }
      if (token.text === "##" && out.length && next) {
        i++;
        const right = named.get(next.text) ?? [next];
        // GNU: ", ## __VA_ARGS__" drops the comma when there is nothing left.
        if (out.at(-1)!.text === ",") {
          if (right.length) {
            used.add(next.text);
            out.push(...this.expand(right));
          } else out.pop();
          continue;
        }
        if (!right.length) continue;
        const left = out.pop()!;
        for (const t of [left, right[0]])
          if (t.kind === "name") this.pasted.add(placeOf(t));
        const text = left.text + right[0].text;
        const kind = /^[a-zA-Z_]\w*$/.test(text)
          ? "name"
          : /^\.?\d/.test(text)
            ? "number"
            : "mark";
        out.push({ kind, text, part: "", from: -1 }, ...right.slice(1));
        continue;
      }
      if (token.text === "__VA_OPT__" && variadic && next?.text === "(") {
        let depth = 0;
        let end = i + 1;
        for (; end < body.length; end++) {
          if (body[end].text === "(") depth++;
          if (body[end].text === ")" && !--depth) break;
        }
        if (named.get(variadic)!.length)
          out.push(
            ...this.substitute(
              { ...macro, body: body.slice(i + 2, end) },
              values,
            ),
          );
        i = end;
        continue;
      }
      const value = named.get(token.text);
      if (!value || token.kind !== "name") {
        out.push(token);
        continue;
      }
      // An operand of ## is used as written.
      if (next?.text === "##") out.push(...value);
      else {
        used.add(token.text);
        out.push(...this.expand(value));
      }
    }
    const dropped = [...named].flatMap(([name, value]) =>
      used.has(name) ? [] : value.filter((t) => t.from >= 0),
    );
    if (dropped.length)
      out.push({
        kind: "ghost",
        text: "",
        part: "",
        from: -1,
        ghosts: dropped,
      });
    return out;
  }
}

function takeArguments(stack: Token[]) {
  const start = stack.length;
  const values: Token[][] = [[]];
  let depth = 0;
  for (let i = start - 1; i >= 0; i--) {
    const token = stack[i];
    if (/^[([{]$/.test(token.text) && depth++ === 0) continue;
    if (/^[)\]}]$/.test(token.text) && --depth === 0) {
      stack.length = i;
      return values.length === 1 && !values[0].length ? [] : values;
    }
    if (token.text === "," && depth === 1) values.push([]);
    else values.at(-1)!.push(token);
  }
}
