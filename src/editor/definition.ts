import type { Doc } from "../model.ts";
import { wordAt, type Occurrence } from "./preprocessor.ts";
import { symbolAt, type Target } from "./symbols.ts";
import { t } from "../i18n/translate.ts";

// Where an occurrence is, in the form the editor opens.
export function location(files: Doc[], { id, from, to }: Occurrence) {
  for (const doc of files) {
    const cell = doc.cells?.find((c) => c.id === id);
    if (doc.id !== id && !cell) continue;
    const rows = (cell ?? doc).source.slice(0, from).split("\n");
    return {
      doc,
      cell: cell?.id,
      line: rows.length,
      col: rows.at(-1)!.length + 1,
      len: to - from,
    };
  }
}

export function definition(doc: Doc, id: string, pos: number, files: Doc[]) {
  if (!wordAt(doc, id, pos)) return;
  return definitionOf(symbolAt(doc, id, pos, files, true), doc, files);
}

export function definitionOf(
  { name, definitions, occurrences }: Target,
  doc: Doc,
  files: Doc[],
) {
  const all = [doc, ...files.filter((f) => f.id !== doc.id)];
  const places = definitions.map((d) => location(all, d));
  // The branches of a condition can each define the name in one file.
  if (new Set(places.map((p) => p?.doc)).size > 1)
    throw Error(
      t("Multiple matches for {name}. Use Search to choose a file.", { name }),
    );
  return places[0] ?? location(all, occurrences[0]);
}
