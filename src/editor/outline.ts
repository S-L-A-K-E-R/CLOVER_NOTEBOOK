import { cppLanguage } from "@codemirror/lang-cpp";
import { TreeFragment } from "@lezer/common";
import { declaredName } from "./signatures.ts";

export type OutlineFunction = { name: string; line: number };

// The outline follows every key press, so parse only around the last edit.
let last = { source: "", fragments: [] as readonly TreeFragment[] };
function parse(source: string) {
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
  const tree = cppLanguage.parser.parse(source, kept);
  last = { source, fragments: TreeFragment.addTree(tree) };
  return tree;
}

// Lists the functions a file defines. It reads the syntax, because a function
// can fit on one line or spread its parameters over several, and because
// "else if (x) {" looks like a definition to a simple search.
export function outlineFunctions(source: string): OutlineFunction[] {
  const functions: OutlineFunction[] = [];
  let line = 1,
    counted = 0;
  parse(source).iterate({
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
