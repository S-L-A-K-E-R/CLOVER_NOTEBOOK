import { newDoc, validPath, type Doc } from "../model.ts";
import {
  basename,
  dirname,
  isInside,
  join,
  resolveInclude,
  resolvePath,
} from "../paths.ts";
import type { Source } from "../runtime/protocol.ts";
import {
  includesOf,
  isHeader,
  publicFile,
  type UserLibrary,
} from "./library.ts";

// One file to compile. Generated ones are not in the library itself.
export type LibraryUnit = { path: string; content?: string };
// What the compiler needs of a library.
export type LibraryBuild = Pick<
  UserLibrary,
  | "key"
  | "name"
  | "files"
  | "includeFolders"
  | "privateFolders"
  | "headers"
  | "defines"
  | "cStandard"
  | "cppStandard"
> & {
  units: LibraryUnit[];
  // Headers that its files include and that no added library has: those of the C
  // library and of the libraries that come with Clover.
  outside: string[];
};

const implementing = /^[ \t]*#[ \t]*define[ \t]+(\w+_IMPLEMENT(?:ATION)?)\b/m;

// The libraries that a program includes, directly or through a header or another
// library. `roots` are the paths of its source files. A header of the workspace wins
// over one of a library, as in the compiler.
export function librariesFor(
  libraries: UserLibrary[],
  files: Source[],
  roots: string[],
  // Where the program finds its own headers.
  folders: string[] = [],
): LibraryBuild[] {
  if (!libraries.length) return [];
  const local = new Map(files.map((file) => [file.path, file]));
  const queue = roots.flatMap((path) => local.get(path) ?? []);
  const program = new Set(queue);
  // Reached headers of each library, which decide what is compiled.
  type Use = { headers: Set<string>; outside: Set<string> };
  const used = new Map<UserLibrary, Use>();

  function reach(library: UserLibrary, header: string): boolean {
    const file = publicFile(library, header);
    if (!file) return false;
    let use = used.get(library);
    if (!use) {
      used.set(library, (use = { headers: new Set(), outside: new Set() }));
      // Its own files can need another library.
      for (const other of library.files)
        if (library.sources.includes(other.path)) follow(library, other);
    }
    if (!use.headers.has(file.path)) {
      use.headers.add(file.path);
      follow(library, file);
    }
    return true;
  }
  function follow(library: UserLibrary, file: Source) {
    const folders = [
      dirname(file.path),
      ...library.includeFolders,
      ...library.privateFolders,
    ];
    const { headers, outside } = used.get(library)!;
    for (const { name } of includesOf(file.content)) {
      const inside = library.files.find((other) =>
        folders.some(
          (folder) => resolvePath(join(folder, name)) === other.path,
        ),
      );
      if (inside) {
        if (headers.has(inside.path)) continue;
        headers.add(inside.path);
        follow(library, inside);
      } else if (
        !libraries.some((other) => other !== library && reach(other, name))
      )
        outside.add(name);
    }
  }

  for (const file of queue)
    for (const { name } of includesOf(file.content)) {
      const header = resolveInclude(local, file.path, name, folders);
      if (!header) libraries.some((library) => reach(library, name));
      else if (!program.has(header)) {
        program.add(header);
        queue.push(header);
      }
    }

  const defined = (macro: string) =>
    queue.some((file) =>
      new RegExp(`^[ \\t]*#[ \\t]*define[ \\t]+${macro}\\b`, "m").test(
        file.content,
      ),
    );
  // A source file that only turns on the code in the header of its library. A
  // program can do it instead, also with a longer macro, such as doctest's
  // DOCTEST_CONFIG_IMPLEMENT_WITH_MAIN.
  const doneByProgram = (library: UserLibrary, path: string) => {
    const source = library.files.find((file) => file.path === path)?.content;
    const macro = implementing.exec(source ?? "")?.[1];
    return !!macro && defined(macro + "\\w*");
  };
  return [...used].map(([library, { headers, outside }]) => ({
    key: library.key,
    name: library.name,
    files: library.files.filter(
      ({ path }) =>
        !library.examples.includes(path) && !/^(readme|licen)/i.test(path),
    ),
    includeFolders: library.includeFolders,
    privateFolders: library.privateFolders,
    headers: library.headers,
    defines: library.defines,
    cStandard: library.cStandard,
    cppStandard: library.cppStandard,
    outside: [...outside],
    units: [
      ...library.sources
        .filter((path) => !doneByProgram(library, path))
        .map((path) => ({ path })),
      ...library.implementations
        .filter(
          ({ header, macro }) =>
            headers.has(publicFile(library, header)?.path ?? "") &&
            // The program may do it itself, as these libraries describe.
            !defined(macro),
        )
        .map(({ header, macro }) => ({
          path:
            `clover_${basename(header).replace(/\W/g, "_")}` +
            (library.language === "c++" ? ".cpp" : ".c"),
          content: `#define ${macro}\n#include "${header}"\n`,
        })),
    ],
  }));
}

// A small program that shows whether the library compiles.
export const trialProgram = (library: UserLibrary) =>
  `#include "${library.headers[0]}"\n\nint main() { return 0; }\n`;
export const trialName = (library: UserLibrary) =>
  library.language === "c++" ? "main.cpp" : "main.c";

// The headers as documents named the way programs include them, so that the
// editor can read them like those of the workspace.
const documents = new WeakMap<UserLibrary, Doc[]>();
export function headerDocs(library: UserLibrary) {
  let docs = documents.get(library);
  if (!docs) {
    const seen = new Set<string>();
    docs = library.includeFolders.flatMap((folder) =>
      library.files.flatMap(({ path, content }) => {
        const name = folder ? path.slice(folder.length + 1) : path;
        if (!isHeader(path) || !isInside(path, folder) || seen.has(name))
          return [];
        seen.add(name);
        return validPath(name) ? [newDoc(name, content)] : [];
      }),
    );
    documents.set(library, docs);
  }
  return docs;
}
