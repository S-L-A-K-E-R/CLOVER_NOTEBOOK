import { isSource } from "../language.ts";
import { dirname, isInside, join, resolvePath } from "../paths.ts";
import {
  compilerOptions,
  shellWords,
  unknown,
  type BuildOptions,
} from "./buildOptions.ts";

type Variable = { text: string; now: boolean };
type Files = { read: (path: string) => string | undefined; folders: string[] };

const longestValue = 20_000;
const deepest = 20;
// A strange file must not keep the editor waiting.
const mostWork = 100_000;
const makesCondition = /^\s*(ifeq|ifneq|ifdef|ifndef|else|endif)\b/;
const compiles =
  /^\s*[-@+]*\s*(?:\S*\/)?(?:\$[({](?:CC|CXX|CPP|LD|COMPILE\.\w+)[)}]|(?:\w+-)*(?:cc|c\+\+|gcc|g\+\+|clang|clang\+\+)(?:-\d+)?)(?=\s)/;

/**
 * Reads the header folders and defines of a Makefile. It follows variables, the
 * usual functions and `include`, and runs nothing. A define that depends on a
 * condition or belongs to one target is left out, because it is not always there.
 */
export function readMakefile(path: string, files: Files): BuildOptions {
  const folder = dirname(path);
  const variables = new Map<string, Variable>();
  for (const name of ["CURDIR", "PWD", "srcdir", "top_srcdir"])
    variables.set(name, { text: ".", now: true });
  let work = 0;
  const expanding = new Set<string>();
  const recipes: string[] = [];
  const mentioned = new Set<string>();
  const visited = new Set<string>();
  read(path);

  function read(file: string) {
    if (visited.has(file)) return;
    visited.add(file);
    const source = files.read(file);
    if (source === undefined) return;
    let conditions = 0;
    let inDefine = false;
    for (const raw of source.replace(/\\\r?\n[ \t]*/g, " ").split(/\r?\n/)) {
      if (inDefine) {
        inDefine = !/^\s*endef\b/.test(raw);
        continue;
      }
      if (raw.startsWith("\t")) {
        recipes.push(raw);
        continue;
      }
      const line = raw.replace(/(^|[^\\])#.*$/, "$1").replace(/\\#/g, "#");
      const condition = makesCondition.exec(line)?.[1];
      if (condition) {
        if (condition === "endif") conditions = Math.max(0, conditions - 1);
        else if (condition !== "else") conditions++;
        continue;
      }
      if (/^\s*(?:(?:override|export)\s+)*define\s/.test(line)) {
        inDefine = !/=/.test(line) || !/\bendef\b/.test(line);
        continue;
      }
      const included = /^\s*[-s]?include\s+(.*)$/.exec(line);
      if (included) {
        for (const name of expand(included[1]).split(/\s+/))
          if (name && !name.includes(unknown))
            read(resolvePath(join(folder, name)));
        continue;
      }
      const set =
        /^\s*(?:(?:override|export|private)\s+)*([^\s:=#?+!]+)\s*(:{0,3}|[?+!])=\s*(.*)$/.exec(
          line,
        );
      if (set) assign(set[1], set[2], set[3].trimEnd(), conditions > 0);
      // What one target sets for itself. Its folders do no harm to the others.
      else {
        const own =
          /^[^=]*:\s*(?:(?:override|export|private)\s+)*[\w.-]+\s*(?::{0,3}|[?+!])=(.*)$/.exec(
            line,
          );
        if (own) mentioned.add(withoutDefines(own[1]));
        // "app: main.c ; cc -DX main.c"
        else if (/^[^;]*:[^;]*;/.test(line))
          recipes.push(line.slice(line.indexOf(";") + 1));
      }
    }
  }

  function assign(
    name: string,
    operator: string,
    text: string,
    conditional: boolean,
  ) {
    const known = variables.get(name);
    if (operator === "?" && known) return;
    if (operator === "!") text = unknown;
    if (conditional) {
      text = withoutDefines(text);
      // Either branch can be the one that counts, so keep the folders of both.
      if (operator !== "+" && known) mentioned.add(known.text);
    }
    const now = operator.startsWith(":");
    if (operator === "+" && known) {
      const added = known.now ? expand(text) : text;
      known.text = (known.text + " " + added).slice(0, longestValue);
      return;
    }
    variables.set(name, { text: now ? expand(text) : text, now });
  }

  // Everything from a "$" up to its closing bracket is one reference.
  function expand(text: string, depth = 0): string {
    if (depth > deepest || ++work > mostWork) return unknown;
    let result = "";
    for (let i = 0; i < text.length && result.length < longestValue; i++) {
      if (text[i] !== "$") {
        result += text[i];
        continue;
      }
      const open = text[++i];
      if (open === "$") result += "$";
      else if (open === "(" || open === "{") {
        const end = closing(text, i);
        result += reference(text.slice(i + 1, end), depth + 1);
        i = end;
      } else if (open) result += value(open, depth + 1);
    }
    return result;
  }
  function value(name: string, depth: number) {
    const known = variables.get(name);
    // A variable that nothing sets is empty in make, except for its own ones.
    if (!known) return /^[@<^?*%+|]/.test(name) ? unknown : "";
    if (known.now) return known.text;
    // Make refuses a variable that names itself.
    if (expanding.has(name)) return unknown;
    expanding.add(name);
    const text = expand(known.text, depth);
    expanding.delete(name);
    return text;
  }
  function reference(inside: string, depth: number): string {
    const call = /^([a-z][a-z-]*)\s+([^]*)$/.exec(inside);
    if (call) return apply(call[1], call[2], depth);
    const [, name, from, to] = /^([^:]+):([^=]*)=(.*)$/s.exec(inside) ?? [];
    if (name === undefined) return value(expand(inside, depth), depth);
    const list = value(expand(name, depth), depth);
    const [before, after] = [expand(from, depth), expand(to, depth)];
    return before.includes("%")
      ? eachWord(list, replacing(before, after))
      : eachWord(list, replacing("%" + before, "%" + after));
  }
  function apply(name: string, rest: string, depth: number): string {
    const parts = splitArguments(rest);
    const args = () => parts.map((part) => expand(part, depth));
    if (name === "addprefix") {
      const [prefix, list = ""] = args();
      return eachWord(list, (word) => prefix.trim() + word);
    }
    if (name === "addsuffix") {
      const [suffix, list = ""] = args();
      return eachWord(list, (word) => word + suffix.trim());
    }
    if (name === "patsubst") {
      const [from, to = "", list = ""] = args();
      return eachWord(list, replacing(from.trim(), to.trim()));
    }
    if (name === "foreach") {
      const [variable = "", list = "", body = ""] = parts;
      const saved = variables.get(variable.trim());
      const words = expand(list, depth).split(/\s+/).filter(Boolean);
      const result = words.map((text) => {
        variables.set(variable.trim(), { text, now: true });
        return expand(body, depth);
      });
      if (saved) variables.set(variable.trim(), saved);
      else variables.delete(variable.trim());
      return result.join(" ");
    }
    const [text = ""] = args();
    if (["strip", "sort", "abspath", "realpath"].includes(name)) {
      const words = text.split(/\s+/).filter(Boolean);
      return (name === "sort" ? [...new Set(words)] : words).join(" ");
    }
    if (name === "dir")
      return eachWord(text, (word) => (dirname(word) || ".") + "/");
    if (name === "wildcard") return eachWord(text, matching);
    if (name === "shell") return listedFolders(text) ?? unknown;
    return unknown;
  }

  // Folders that a pattern names, such as lib/*/inc.
  function matching(pattern: string) {
    const wanted = pattern.replace(/\/+$/, "");
    if (!/[*?]/.test(wanted)) return wanted;
    const test = new RegExp(
      "^" +
        resolvePath(join(folder, wanted))
          .replace(/[.+^${}()|[\]\\]/g, "\\$&")
          .replace(/\*/g, "[^/]*")
          .replace(/\?/g, "[^/]") +
        "$",
    );
    return files.folders
      .filter((path) => test.test(path))
      .map(here)
      .join(" ");
  }
  // "find src -type d" is how many Makefiles list their folders.
  function listedFolders(command: string) {
    const [, starts] =
      /^\s*find\s+((?:[^-\s]\S*\s+)*)-type\s+d\s*$/.exec(command) ?? [];
    if (starts === undefined || command.includes(unknown)) return;
    return (starts.trim() || ".")
      .split(/\s+/)
      .flatMap((start) => {
        const top = resolvePath(join(folder, start));
        return [
          here(top),
          ...files.folders
            .filter((path) => top !== path && isInside(path, top))
            .map(here),
        ];
      })
      .join(" ");
  }
  // From the folder of the Makefile, as it would write it itself.
  function here(path: string) {
    if (path === folder) return ".";
    return isInside(path, folder)
      ? path.slice(folder ? folder.length + 1 : 0)
      : unknown;
  }

  // Folders do no harm where they are not needed, so those of every variable count.
  const include: string[] = [];
  for (const text of [
    ...[...variables.keys()].map((name) => `$(${name})`),
    ...mentioned,
  ])
    include.push(...compilerOptions(shellWords(expand(text))).include);
  // A define counts if every command that compiles a file has it. One that only
  // the tests or a debug build get would change the program.
  let shared: string[] | undefined;
  for (const line of recipes) {
    if (!compiles.test(line)) continue;
    const words = shellWords(expand(line));
    const options = compilerOptions(words);
    include.push(...options.include);
    if (words.some((word) => word === "-c" || isSource(word)))
      shared = shared
        ? shared.filter((define) => options.defines.includes(define))
        : options.defines;
  }
  // The rules that make has itself use these.
  const defines =
    shared ??
    compilerOptions(shellWords(expand("$(CPPFLAGS) $(CFLAGS) $(CXXFLAGS)")))
      .defines;
  return {
    include: include.map((path) =>
      path.startsWith("/") ? path : resolvePath(join(folder, path)),
    ),
    defines,
  };
}

const withoutDefines = (text: string) =>
  text.replace(/(^|\s)-D\s*("[^"]*"|'[^']*'|\\.|[^\s"'\\])+/g, "$1");

const eachWord = (list: string, change: (word: string) => string) =>
  list.split(/\s+/).filter(Boolean).map(change).join(" ");

function replacing(from: string, to: string) {
  const at = from.indexOf("%");
  const [start, end] =
    at < 0 ? [from, ""] : [from.slice(0, at), from.slice(at + 1)];
  return (word: string) => {
    if (at < 0) return word === from ? to : word;
    if (
      word.length < start.length + end.length ||
      !word.startsWith(start) ||
      !word.endsWith(end)
    )
      return word;
    const stem = word.slice(start.length, word.length - end.length);
    return to.replace("%", () => stem);
  };
}

function closing(text: string, start: number) {
  const open = text[start];
  const close = open === "(" ? ")" : "}";
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === open) depth++;
    else if (text[i] === close && !--depth) return i;
  }
  return text.length;
}

function splitArguments(text: string) {
  const parts = [""];
  let depth = 0;
  for (const c of text) {
    if (c === "(" || c === "{") depth++;
    else if (c === ")" || c === "}") depth--;
    if (c === "," && !depth) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts;
}
