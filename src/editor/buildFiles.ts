// Recognizes the files of build tools and gives them syntax colors and the
// right kind of indentation. The colors themselves come from the theme,
// through the highlighting tags.
import { StreamLanguage } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { isCodeFile, isNotebook } from "../language.ts";
import { basename } from "../paths.ts";
import { cmake } from "./cmake.ts";
import { makefile } from "./makefile.ts";
import { realTabs } from "./realTabs.ts";

const kinds = [
  {
    label: "CMake",
    names: /^cmakelists\.txt$|\.cmake(?:\.in)?$/i,
    language: StreamLanguage.define(cmake),
    tabs: false,
  },
  {
    // Also variants such as Makefile.am and Makefile.linux.
    label: "Makefile",
    names: /^(?:gnu)?makefile(?:[._-][\w-]+)?$|\.(?:mk|mak|make)$/i,
    language: StreamLanguage.define(makefile),
    // Make accepts a command only after a real tab.
    tabs: true,
  },
];

export function buildFile(path: string) {
  const name = basename(path);
  // Makefile.c is C and Makefile.md is Markdown.
  if (/\.(?:[ch]|md)$/i.test(name) || isCodeFile(name) || isNotebook(name))
    return;
  return kinds.find((kind) => kind.names.test(name));
}

export function buildFileExtension(path: string): Extension {
  const kind = buildFile(path);
  if (!kind) return [];
  return kind.tabs ? [kind.language, realTabs] : kind.language;
}
