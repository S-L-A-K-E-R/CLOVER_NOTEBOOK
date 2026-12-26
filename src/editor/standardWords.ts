import { cppLanguage } from "@codemirror/lang-cpp";
import { isHeader } from "../language.ts";
import { restoreStandard, type Doc, type Standard } from "../model.ts";
import { includeLine } from "../catalog.ts";
import { resolveInclude } from "../paths.ts";
import { includeFolders } from "../project/projectOptions.ts";
import { declaredName } from "./signatures.ts";

export type Word = { label: string; type: string; include?: string };
const baseline =
  "auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while";
const additions = [
  [1999, "inline restrict _Bool _Complex"],
  [
    2011,
    "_Alignas _Alignof _Atomic _Generic _Noreturn _Static_assert _Thread_local",
  ],
  [
    2023,
    "bool true false alignas alignof constexpr nullptr static_assert thread_local typeof typeof_unqual",
  ],
] as const;
const functions = [
  [
    1990,
    "stdio.h",
    "printf fprintf scanf fscanf sscanf puts fputs fgets getchar putchar fopen fclose fflush fread fwrite fseek ftell rewind feof perror",
  ],
  [1999, "stdio.h", "snprintf"],
  [
    1990,
    "stdlib.h",
    "malloc realloc calloc free exit rand srand abs atoi strtol strtod qsort bsearch",
  ],
  [
    1990,
    "string.h",
    "memcpy memset memcmp memmove strlen strcmp strcpy strncpy strstr strcat strchr",
  ],
  [1990, "math.h", "sqrt pow exp log sin cos tan atan2 floor ceil fabs"],
  [1999, "math.h", "round fmax fmin"],
  [1990, "time.h", "time clock"],
  [1990, "plot.h", "plot plot_chart plot_bar plot_histogram plot_heatmap"],
  [1990, "picture.h", "show_picture"],
  [1990, "sound.h", "play_sound"],
  [
    1990,
    "raylib.h",
    "InitWindow BeginDrawing ClearBackground EndDrawing WindowShouldClose CloseWindow DrawCircle DrawText DrawLine DrawRectangle SetTargetFPS",
  ],
] as const;
const macros = [
  [1999, "stdbool.h", "bool true false"],
  [2011, "stdalign.h", "alignas alignof"],
  [2011, "assert.h", "static_assert"],
] as const;

export function edition(standard: Standard) {
  const suffix = restoreStandard(standard).slice(-2);
  return Number((suffix.startsWith("9") ? "19" : "20") + suffix);
}

type Facts = { headers: Set<string>; declared: Set<string> };
const cache = new WeakMap<{ source: string }, Facts>();
// The language parser is shared with C++. Give C identifiers such as
// "nullptr" neutral spellings of the same length before reading declarations.
const ambiguous =
  /\b(?:bool|true|false|alignas|alignof|constexpr|nullptr|static_assert|thread_local|typeof|typeof_unqual|inline|restrict)\b/g;
function facts(part: { source: string }): Facts {
  const cached = cache.get(part);
  if (cached) return cached;
  const source = part.source.slice(0, 120000);
  const headers = new Set<string>(),
    declared = new Set<string>();
  const tree = cppLanguage.parser.parse(
    source.replace(ambiguous, (word) => "_" + word.slice(1)),
  );
  tree.iterate({
    enter(n) {
      if (n.name === "PreprocDirective") {
        const line = source.slice(n.from, n.to);
        const header = /^#\s*include\s*[<"]([^">]+)[">]/.exec(line);
        const macro = /^#\s*define\s+([A-Za-z_]\w*)/.exec(line);
        if (header) headers.add(header[1]);
        if (macro) declared.add(macro[1]);
        return false;
      }
      if (n.name === "Enumerator") {
        const name = n.node.getChild("Identifier");
        if (name) declared.add(source.slice(name.from, name.to));
        return false;
      }
      if (
        ![
          "Declaration",
          "FunctionDefinition",
          "ParameterDeclaration",
          "TypeDefinition",
        ].includes(n.name)
      )
        return;
      const type = n.name === "TypeDefinition";
      const kind = type ? "TypeIdentifier" : "Identifier";
      for (let child = n.node.firstChild; child; child = child.nextSibling) {
        // In 'typedef Old New', Old is a reference. Only visit declarators,
        // never initializers, argument values or array bounds.
        if (
          type &&
          child.prevSibling?.name === "typedef" &&
          child.name === kind
        )
          continue;
        if (child.name !== kind && !child.name.endsWith("Declarator")) continue;
        const id = declaredName(child, kind);
        if (id) declared.add(source.slice(id.from, id.to));
      }
    },
  });
  const value = { headers, declared };
  cache.set(part, value);
  return value;
}

export function standardWords(
  standard: Standard,
  file: Doc,
  files: Doc[],
  id: string,
  live: string,
) {
  const year = edition(standard);
  const headers = new Set<string>(file.cells ? ["stdio.h"] : []);
  const project = new Set<string>();
  const local = new Map(
    files.filter((f) => isHeader(f.name)).map((f) => [f.name, f]),
  );
  const folders = includeFolders(files, file.name);
  const visited = new Set<string>();
  function visit(part: { id: string; source: string }, path = file.name) {
    if (visited.has(part.id)) return;
    visited.add(part.id);
    const data = facts(
      part.id === id && part.source !== live ? { source: live } : part,
    );
    for (const name of data.declared) project.add(name);
    for (const name of data.headers) {
      headers.add(name);
      const header = resolveInclude(local, path, name, folders);
      if (header) visit(header, header.name);
    }
  }
  if (file.cells) {
    for (const cell of file.cells) {
      if (cell.kind !== "markdown") visit(cell);
      if (cell.id === id) break;
    }
  } else visit(file);

  const words = new Map<string, Word>();
  function add(list: string, type: string, header?: string) {
    for (const label of list.split(" "))
      words.set(label, {
        label,
        type,
        include:
          header && !headers.has(header) ? includeLine(header) : undefined,
      });
  }
  add(baseline, "keyword");
  for (const [since, list] of additions)
    if (year >= since) add(list, "keyword");
  if (year < 2023)
    for (const [since, header, list] of macros)
      if (year >= since) add(list, "constant", header);
  for (const [since, header, list] of functions)
    if (year >= since) add(list, "function", header);
  for (const label of project)
    if (words.get(label)?.type !== "keyword")
      words.set(label, { label, type: "variable" });
  return [...words.values()];
}
