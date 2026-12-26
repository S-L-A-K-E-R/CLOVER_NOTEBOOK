import { isHeader, isSource, languageOf, type Language } from "../language.ts";
import type { Doc } from "../model.ts";
import {
  cellIndex,
  planNotebook,
  type Problem,
  type Step,
} from "../notebook.ts";
import { resolveInclude } from "../paths.ts";
import { includeFolders } from "../project/projectOptions.ts";
import { includesOf } from "../userLibraries/library.ts";
import { programPath } from "../workspace.ts";

// What Clang has to look at to find the mistakes in a file while the user types.

export type LiveCheck = {
  // The program, which is another file than the one on show for a header.
  root: Doc;
  code: string;
  fileName: string;
  language: Language;
  // The header is checked by itself, because no program includes it.
  alone: boolean;
  /** Turns the places that Clang names into those of the workspace. */
  place: (problems: Problem[]) => Problem[];
};

const included = new WeakMap<Doc, string[]>();
function includesIn(doc: Doc) {
  let names = included.get(doc);
  if (!names) {
    const parts = doc.cells?.filter((c) => c.kind !== "markdown") ?? [doc];
    names = parts.flatMap(({ source }) =>
      includesOf(source).map(({ name }) => name),
    );
    included.set(doc, names);
  }
  return names;
}

/** A source file that includes this header, directly or through another one. */
function programWith(header: Doc, files: Doc[]) {
  const headers = new Map(
    files.filter((f) => isHeader(f.name)).map((f) => [f.name, f]),
  );
  return files.find((root) => {
    if (root.cells || !isSource(root.name)) return false;
    const folders = includeFolders(files, root.name);
    const reached = new Set([root]);
    for (const doc of reached)
      for (const name of includesIn(doc)) {
        const next = resolveInclude(headers, doc.name, name, folders);
        if (next === header) return true;
        if (next) reached.add(next);
      }
    return false;
  });
}

/** `history` has the cells of a notebook that ran, in that order. */
export function liveCheck(
  file: Doc,
  files: Doc[],
  history: Step[] = [],
): LiveCheck | undefined {
  if (file.cells) {
    const { cells } = file;
    const code = cells.filter((cell) => cell.kind !== "markdown");
    if (!code.some(({ source }) => source.trim())) return;
    // A cell can use what the cells that ran before it declare, wherever they are.
    const ran =
      file.executionMode === "top-to-bottom"
        ? []
        : [...new Set(history.map(({ id }) => id))];
    const ordered = [
      ...ran.flatMap((id) => code.find((cell) => cell.id === id) ?? []),
      ...code.filter(({ id }) => !ran.includes(id)),
    ];
    const language = languageOf(file);
    const plan = planNotebook(ordered, undefined, [], file.executionMode, {
      language,
    });
    return {
      root: file,
      code: plan.source,
      fileName: programPath(file),
      language,
      alone: false,
      place: (problems) =>
        problems.map((problem) => {
          const at = cellIndex(problem.file);
          const cell = at === undefined ? undefined : ordered[at];
          return cell
            ? {
                ...problem,
                file: problem.file.replace(
                  /\d+/,
                  String(cells.indexOf(cell) + 1),
                ),
              }
            : problem;
        }),
    };
  }
  const header = isHeader(file.name);
  if (!header && !isSource(file.name)) return;
  const root = (header && programWith(file, files)) || file;
  return {
    root,
    code: root.source,
    fileName: root.name,
    language: languageOf(root, files),
    alone: header && root === file,
    place: (problems) => problems,
  };
}
