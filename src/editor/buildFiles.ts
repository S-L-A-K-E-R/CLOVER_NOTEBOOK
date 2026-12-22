// Recognizes the files of build tools and gives them syntax colors. The colors
// themselves come from the theme, through the highlighting tags.
import { StreamLanguage } from "@codemirror/language";
import { basename } from "../paths.ts";
import { cmake } from "./cmake.ts";
import { makefile } from "./makefile.ts";

const kinds = [
  {
    label: "CMake",
    names: /^cmakelists\.txt$|\.cmake(?:\.in)?$/i,
    language: StreamLanguage.define(cmake),
  },
  {
    // Also variants such as Makefile.am and Makefile.linux.
    label: "Makefile",
    names: /^(?:gnu)?makefile(?:[._-][\w-]+)?$|\.(?:mk|mak|make)$/i,
    language: StreamLanguage.define(makefile),
  },
];

export function buildFile(path: string) {
  const name = basename(path);
  // Makefile.c is C and Makefile.md is Markdown.
  if (/\.(?:[ch]|md|ccnb)$/i.test(name)) return;
  return kinds.find((kind) => kind.names.test(name));
}
