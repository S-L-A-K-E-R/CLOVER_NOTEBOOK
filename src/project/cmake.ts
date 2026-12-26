import { dirname, join, resolvePath } from "../paths.ts";
import {
  compilerOptions,
  isDefine,
  shellWords,
  unknown,
  type BuildOptions,
} from "./buildOptions.ts";

type Argument = { text: string; quoted: boolean };
type Command = { name: string; args: Argument[] };
type Files = { read: (path: string) => string | undefined };
export type CMakeOptions = BuildOptions & {
  // The programs, with the source files that they name.
  programs: { name: string; sources: string[]; defines: string[] }[];
};

// Comments, bracket arguments, quoted ones and the rest.
const token =
  /#\[(=*)\[[^]*?\]\1\]|#[^\n]*|\[(=*)\[([^]*?)\]\2\]|"((?:[^"\\]|\\[^])*)"|([()])|((?:[^\s()#"\\]|\\[^])(?:[^\s()#"\\]|\\[^]|"(?:[^"\\]|\\[^])*")*)/g;

function commands(source: string): Command[] {
  const result: Command[] = [];
  let word = "";
  let current: Command | undefined;
  let depth = 0;
  for (const match of source.matchAll(token)) {
    const [, , , bracket, quoted, mark, plain] = match;
    if (mark === "(") {
      if (!depth++) current = { name: word.toLowerCase(), args: [] };
    } else if (mark === ")") {
      if (depth && !--depth && current) {
        result.push(current);
        current = undefined;
      }
    } else if (!depth) word = plain ?? "";
    else if (bracket !== undefined)
      current?.args.push({ text: bracket.replace(/\$/g, "\\$"), quoted: true });
    else if (quoted !== undefined)
      current?.args.push({ text: quoted, quoted: true });
    else if (plain !== undefined)
      current?.args.push({ text: plain, quoted: false });
  }
  return result;
}

const keywords = /^(PUBLIC|PRIVATE|INTERFACE|SYSTEM|BEFORE|AFTER)$/;
const opens = /^(if|foreach|while|function|macro|block)$/;

/**
 * Reads the header folders and defines of a CMakeLists.txt and the folders that it
 * adds. What a condition decides or a function contains is left out, except for
 * folders, which do no harm.
 */
export function readCMake(path: string, files: Files): CMakeOptions {
  const found: CMakeOptions = { include: [], defines: [], programs: [] };
  const targets = new Map<string, CMakeOptions["programs"][number]>();
  const later: { target: string; defines: string[] }[] = [];
  const root = dirname(path);
  const visited = new Set<string>();
  read(path, new Map([["CMAKE_SOURCE_DIR", "/" + root]]));
  for (const { target, defines } of later)
    (targets.get(target)?.defines ?? found.defines).push(...defines);
  found.programs = [...targets.values()];
  return found;

  function read(file: string, inherited: Map<string, string>) {
    if (visited.has(file)) return;
    visited.add(file);
    const source = files.read(file);
    if (source === undefined) return;
    const folder = dirname(file);
    const variables = new Map(inherited);
    for (const name of ["CMAKE_CURRENT_SOURCE_DIR", "CMAKE_CURRENT_LIST_DIR"])
      variables.set(name, "/" + folder);

    // A path of the workspace starts with "/" here, like its variables.
    const place = (text: string) =>
      text.startsWith("/")
        ? resolvePath(text)
        : resolvePath(join(folder, text));
    const values = (args: Argument[]) =>
      args.flatMap(({ text, quoted }) => {
        const value = expand(text, variables);
        return quoted && !value.includes(";")
          ? [value]
          : value.split(";").filter(Boolean);
      });
    const blocks: string[] = [];
    for (const { name, args } of commands(source)) {
      if (opens.test(name)) blocks.push(name);
      else if (/^end/.test(name)) blocks.pop();
      if (blocks.some((block) => block === "function" || block === "macro"))
        continue;
      const certain = !blocks.length;
      const list = values(args);
      const [first = "", ...rest] = list;
      if (name === "project") {
        variables.set("PROJECT_NAME", first);
        variables.set("CMAKE_PROJECT_NAME", first);
        variables.set("PROJECT_SOURCE_DIR", "/" + folder);
        variables.set(first + "_SOURCE_DIR", "/" + folder);
        const at = rest.indexOf("VERSION");
        if (at >= 0) {
          const version = rest[at + 1] ?? "";
          const pieces = version.split(".");
          for (const prefix of ["PROJECT_VERSION", first + "_VERSION"]) {
            variables.set(prefix, version);
            ["_MAJOR", "_MINOR", "_PATCH", "_TWEAK"].forEach((part, i) =>
              variables.set(prefix + part, pieces[i] ?? ""),
            );
          }
        }
      } else if (name === "set") {
        const end = rest.findIndex((x) => /^(CACHE|PARENT_SCOPE)$/.test(x));
        const value = (end < 0 ? rest : rest.slice(0, end)).join(";");
        // In a condition, another branch can set it to something else.
        variables.set(
          first,
          certain || !variables.has(first) ? value : variables.get(first)!,
        );
      } else if (name === "list" && first === "APPEND")
        variables.set(
          rest[0],
          [variables.get(rest[0]), ...rest.slice(1)].filter(Boolean).join(";"),
        );
      else if (name === "add_subdirectory")
        read(join(place(first), "CMakeLists.txt"), variables);
      else if (name === "include" && /\.cmake$/.test(first))
        read(place(first), variables);
      else if (name === "add_executable")
        targets.set(first, {
          name: first,
          sources: rest.map(place),
          defines: [],
        });
      else if (name === "target_sources")
        targets
          .get(first)
          ?.sources.push(...rest.filter((x) => !keywords.test(x)).map(place));
      else if (
        name === "include_directories" ||
        name === "target_include_directories"
      ) {
        for (const text of name === "include_directories" ? list : rest) {
          const path = text
            .replace(/^\$<BUILD_INTERFACE:([^<>]*)>$/, "$1")
            .trim();
          if (path && !keywords.test(path) && !/\$<|\0/.test(path))
            found.include.push(place(path));
        }
      } else if (name === "add_definitions" || name === "add_compile_options")
        options(list);
      else if (name === "target_compile_options") options(rest, first);
      else if (name === "add_compile_definitions") defines(list);
      else if (name === "target_compile_definitions") defines(rest, first);
      else if (name === "set_property" || name === "set_target_properties")
        continue;

      function options(words: string[], target?: string) {
        const read = compilerOptions(
          words.flatMap((word) =>
            word.startsWith("SHELL:") ? shellWords(word.slice(6)) : [word],
          ),
        );
        found.include.push(...read.include.map(place));
        defines(read.defines, target);
      }
      function defines(words: string[], target?: string) {
        if (!certain) return;
        const all = words
          .map((word) => word.replace(/^-D/, ""))
          .filter(
            (word) =>
              !keywords.test(word) && !/\$<|\0/.test(word) && isDefine(word),
          );
        if (target) later.push({ target, defines: all });
        else found.defines.push(...all);
      }
    }
  }
}

function expand(text: string, variables: Map<string, string>) {
  let result = text;
  // From the inside out, because a name can contain another one.
  for (let i = 0; i < 20 && /\$\{[^${}]*\}/.test(result); i++)
    result = result.replace(
      /(\\?)\$(ENV|CACHE)?\{([^${}]*)\}/g,
      (whole, escaped: string, other: string, name: string) =>
        escaped
          ? "$\u0001" + whole.slice(3)
          : other
            ? unknown
            : (variables.get(name) ??
              (/BINARY_DIR|_FOUND$|INCLUDE/.test(name) ? unknown : "")),
    );
  return result.replace(/\$\u0001/g, "${").replace(/\\([^])/g, "$1");
}
