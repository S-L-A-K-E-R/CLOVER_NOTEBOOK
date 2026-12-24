import { cppLanguage } from "@codemirror/lang-cpp";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { TreeFragment, type Parser, type SyntaxNode } from "@lezer/common";
import { functionsIn } from "./functions.ts";
import { readableCpp } from "./cppSyntax.ts";
import { readableC } from "./cSyntax.ts";
import { declaredName } from "./signatures.ts";

export type OutlineFunction = { name: string; line: number };
export type OutlineHeading = {
  text: string;
  level: number;
  line: number;
  // How many headings before it have the same text.
  repeat: number;
};

// The outline follows every key press, so parse only around the last edit.
let last = {
  source: "",
  fragments: [] as readonly TreeFragment[],
  parser: cppLanguage.parser as Parser,
};
function parse(source: string, parser: Parser) {
  if (last.parser !== parser) last = { source: "", fragments: [], parser };
  const old = last.source;
  const shorter = Math.min(old.length, source.length);
  let start = 0,
    end = 0;
  while (start < shorter && old[start] === source[start]) start++;
  while (
    end < shorter - start &&
    old[old.length - 1 - end] === source[source.length - 1 - end]
  )
    end++;
  const kept = TreeFragment.applyChanges(last.fragments, [
    {
      fromA: start,
      toA: old.length - end,
      fromB: start,
      toB: source.length - end,
    },
  ]);
  const tree = parser.parse(source, kept);
  last = { source, fragments: TreeFragment.addTree(tree), parser };
  return tree;
}

// Lists the functions a file defines. It reads the syntax, because a function
// can fit on one line or spread its parameters over several, and because
// "else if (x) {" looks like a definition to a simple search.
export function outlineFunctions(
  source: string,
  cpp = false,
): OutlineFunction[] {
  if (cpp) return cppOutline(source);
  const functions: OutlineFunction[] = [];
  let line = 1,
    counted = 0;
  parse(readableC(source), cppLanguage.parser).iterate({
    enter(cursor) {
      if (cursor.name === "CompoundStatement") return false;
      if (cursor.name !== "FunctionDefinition") return;
      const id = declaredName(cursor.node);
      if (!id) return;
      const name = source.slice(id.from, id.to);
      for (; counted < id.from; counted++)
        if (source.charCodeAt(counted) === 10) line++;
      functions.push({ name, line });
      return false;
    },
  });
  return functions;
}

// In C++ also the functions of classes, with the class: "Circle::area".
function cppOutline(source: string): OutlineFunction[] {
  const tree = parse(readableCpp(source), cppLanguage.parser);
  let line = 1,
    counted = 0;
  return functionsIn(tree, source).map(({ name, id }) => {
    for (; counted < id.from; counted++)
      if (source.charCodeAt(counted) === 10) line++;
    return { name, line };
  });
}

// Punctuation and addresses that a reader of the page doesn't see.
const hidden = /Mark$|^(?:URL|LinkTitle|LinkLabel|HTMLTag|Comment)$/;

function headingText(heading: SyntaxNode, source: string) {
  let text = "";
  let at = heading.from;
  heading.cursor().iterate((node) => {
    if (!hidden.test(node.name)) return;
    text += source.slice(at, node.from);
    at = Math.max(at, node.to);
    return false;
  });
  return (text + source.slice(at, heading.to)).replace(/\s+/g, " ").trim();
}

// The settings that can come before a Markdown page, which are not part of it.
const frontMatter = /^---[ \t]*\n(?=\w[\w .-]*:)[^]*?\n---[ \t]*(?:\n|$)/;

/** Lists the headings of a Markdown file, without those in quotes and lists. */
export function outlineHeadings(source: string): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  const seen = new Map<string, number>();
  const start = frontMatter.exec(source)?.[0].length ?? 0;
  let line = 1,
    counted = 0;
  parse(source, markdownLanguage.parser).iterate({
    enter({ name, from, node }) {
      if (name === "Document") return;
      const level = /^(?:ATX|Setext)Heading(\d)$/.exec(name)?.[1];
      if (!level || from < start) return false;
      const text = headingText(node, source);
      if (!text) return false;
      for (; counted < from; counted++)
        if (source.charCodeAt(counted) === 10) line++;
      const repeat = seen.get(text) ?? 0;
      seen.set(text, repeat + 1);
      headings.push({ text, level: Number(level), line, repeat });
      return false;
    },
  });
  return headings;
}
