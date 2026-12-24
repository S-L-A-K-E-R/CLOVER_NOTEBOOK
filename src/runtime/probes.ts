import { cppLanguage } from "@codemirror/lang-cpp";
import { parseCpp } from "../editor/cppSyntax.ts";
import type { SyntaxNode } from "@lezer/common";
import { t } from "../i18n/translate.ts";
import { cppFunctions, cppProgram } from "./cppProbes.ts";

export const unreadable = () =>
  Error(
    t(
      "Could not parse this code for analysis. Use Run for compiler diagnostics.",
    ),
  );

// Instrument a private build, retaining original user line numbers. Coordinates
// are resolved before edits, including #line directives from planNotebook.
export function probeSource(source: string, file: string, notebook: boolean) {
  if (source.length > 128 * 1024)
    throw Error(t("Analysis supports up to 128 KiB of source code."));
  const text = (node: SyntaxNode) => source.slice(node.from, node.to);
  const cpp = cppProgram(file);
  const tree = cpp ? parseCpp(source) : cppLanguage.parser.parse(source);
  // C++ has more that Clover can't read, so it skips only those functions.
  if (!cpp)
    tree.iterate({
      enter(n) {
        if (n.type.isError) throw unreadable();
        if (
          n.name === "PreprocDirective" &&
          /^#\s*(if|else|elif|endif)/.test(text(n.node))
        )
          throw Error(
            t(
              "Analysis does not support conditional compilation. Use Run instead.",
            ),
          );
      },
    });
  const locations: { cell: number; line: number }[] = [];
  const offsets: number[] = [];
  let line = 1,
    cell = -1,
    offset = 0;
  for (const row of source.split("\n")) {
    offsets.push(offset);
    locations.push({ cell, line: line++ });
    offset += row.length + 1;
    const mark = notebook && row.match(/^#line (\d+) "cell-(\d+)\.(?:c|cpp)"$/);
    if (mark) {
      line = Number(mark[1]);
      cell = Number(mark[2]) - 1;
    }
  }
  function locate(pos: number) {
    let lo = 0,
      hi = offsets.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid] <= pos) lo = mid;
      else hi = mid;
    }
    return locations[lo];
  }
  const edits = new Map<number, string>();
  let size = 0;
  function insert(pos: number, extra: string) {
    size += extra.length;
    if (size > 512 * 1024)
      throw Error(t("Too many probes. Try a smaller program."));
    edits.set(pos, (edits.get(pos) ?? "") + extra);
  }
  function build(prelude: string) {
    let result = prelude + '\n#line 1 "' + file + '"\n',
      prev = 0;
    for (const [pos, edit] of [...edits].sort(([a], [b]) => a - b)) {
      result += source.slice(prev, pos) + edit;
      prev = pos;
    }
    return result + source.slice(prev);
  }
  const cFunctions = () =>
    tree.topNode.getChildren("FunctionDefinition").map((def) => {
      const body = def.getChild("CompoundStatement");
      let decl = def.firstChild;
      while (decl && !decl.name.endsWith("Declarator")) decl = decl.nextSibling;
      while (decl?.name === "PointerDeclarator") decl = decl.firstChild;
      const id = decl?.getChild("Identifier");
      if (!body || !id)
        throw Error(t("Unsupported function declarator. Use Run instead."));
      return { body, fn: text(id), id, suspends: false };
    });
  const functions = cpp ? cppFunctions(tree, source) : cFunctions();
  // The cells of a notebook are all in main, so there is nothing without it.
  if (cpp && notebook && !functions.some(({ fn }) => fn === "main"))
    throw unreadable();
  if (!functions.length) throw Error(t("No functions to analyze."));
  return { cpp, functions, text, insert, locate, build, tree };
}
