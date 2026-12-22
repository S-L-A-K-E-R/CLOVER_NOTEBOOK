import { cppLanguage } from "@codemirror/lang-cpp";
import type { Doc } from "../model.ts";
import { docWords, findMacro, macroAt } from "./preprocessor.ts";
import { indexSymbols, type Target } from "./symbols.ts";

function location(doc: Doc, binding: Target) {
  const { id, from, to } = binding.definition;
  const cell = doc.cells?.find((c) => c.id === id);
  const rows = (cell ?? doc).source.slice(0, from).split("\n");
  return {
    doc,
    cell: cell?.id,
    line: rows.length,
    col: rows.at(-1)!.length + 1,
    len: to - from,
  };
}

export function definition(doc: Doc, id: string, pos: number, files: Doc[]) {
  const macro = macroAt(doc, id, pos);
  if (macro) return location(doc, macro);
  const local = indexSymbols(doc);
  const hit = local.at(id, pos);
  if (hit && !hit.prototype && !local.invalid.has(hit.name))
    return location(doc, hit);
  const source = (doc.cells?.find((c) => c.id === id) ?? doc).source;
  const tree = cppLanguage.parser.parse(source);
  const identifier = ([-1, 1] as const)
    .map((side) => tree.resolveInner(pos, side))
    .find((n) => n.name === "Identifier");
  if (!identifier) return;
  const name = source.slice(identifier.from, identifier.to);
  if (local.invalid.has(name))
    throw Error("Multiple definitions in this document.");
  const found: { doc: Doc; binding: Target; prototype?: boolean }[] = [];
  if (hit) found.push({ doc, binding: hit, prototype: hit.prototype });
  // Other notebooks are isolated programs. Only look up workspace globals,
  // never another translation unit's private static function or local.
  for (const other of files) {
    if (
      doc === other ||
      doc.id === other.id ||
      !/\.[ch]$/.test(other.name) ||
      (doc.cells && !other.name.endsWith(".h")) ||
      !other.source.includes(name)
    )
      continue;
    const shared =
      other.name.endsWith(".h") && findMacro(docWords(other), name);
    if (shared) {
      found.push({ doc: other, binding: shared });
      continue;
    }
    const index = indexSymbols(other);
    const binding = index.globals.get(name);
    if (!binding || (binding.internal && other.name.endsWith(".c"))) continue;
    if (index.invalid.has(name))
      throw Error("Multiple definitions in " + other.name);
    found.push({ doc: other, binding, prototype: binding.prototype });
  }
  const definitions = found.filter((f) => !f.prototype);
  const candidates = definitions.length ? definitions : found;
  if (candidates.length > 1)
    throw Error(
      "Multiple matches for " + name + ". Use Search to choose a file.",
    );
  const match = candidates[0];
  return match && location(match.doc, match.binding);
}
