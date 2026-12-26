import type { Language } from "../language.ts";
import type { Doc } from "../model.ts";
import { editedCells } from "../notebook.ts";
import type { CSymbol, SymbolKind } from "./cParser.ts";
import {
  docWords,
  wordAt,
  words,
  type DocWord,
  type Occurrence,
} from "./preprocessor.ts";
import { isLibraryFunction } from "./signatures.ts";
import {
  isC,
  mentions,
  programs,
  SymbolIndex,
  type Program,
} from "./symbolIndex.ts";
import { setsOptions } from "../project/projectOptions.ts";
import { t } from "../i18n/translate.ts";

// What the rename and reference dialogs show.
export type Target = {
  name: string;
  kind: SymbolKind | "macro" | "macro parameter";
  occurrences: Occurrence[];
  definitions: Occurrence[];
};

const keywords = new Set(
  "auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Alignas _Alignof _Atomic _Bool _Complex _Generic _Imaginary _Noreturn _Static_assert _Thread_local alignas alignof bool constexpr false nullptr static_assert thread_local true typeof typeof_unqual asm main NULL stdin stdout stderr defined".split(
    " ",
  ),
);
const cppKeywords = new Set(
  "and and_eq asm bitand bitor catch char8_t char16_t char32_t class compl concept consteval constinit const_cast co_await co_return co_yield decltype delete dynamic_cast explicit export friend mutable namespace new noexcept not not_eq operator or or_eq private protected public reinterpret_cast requires static_cast template this throw try typeid typename using virtual wchar_t xor xor_eq".split(
    " ",
  ),
);
export const reserved = (name: string, language: Language) =>
  keywords.has(name) || (language === "c++" && cppKeywords.has(name));

// Library headers read these names, so a new spelling would switch off the
// behavior they configure.
const librarySetting =
  /^_[_A-Z]|^NDEBUG$|_IMPLEMENTATION$|^(STBDS|CJSON|RAYMATH)_/;
// Macros of the C library. A program that defines its own often does so only
// when the library lacks it, and otherwise uses the library's.
const libraryMacro =
  /^(is(inf|nan|finite|normal)|signbit|fpclassify|NAN|INFINITY|HUGE_VAL[FL]?|EOF|errno|assert|offsetof|va_\w+|RAND_MAX|SIZE_MAX|U?(CHAR|SHRT|INT|LONG|LLONG|INT\d+)_(MIN|MAX)|PRI[a-zA-Z]\w*)$/;

// Whether the symbol commands have something to work on here.
export const onSymbol = (source: string, offset: number) =>
  words(source).some(
    (w) =>
      w.from <= offset && offset <= w.to && !w.header && !keywords.has(w.name),
  );

const key = ({ id, from }: Occurrence) => id + ":" + from;
const unique = <T>(values: Iterable<T>) => [...new Set(values)];

type Found = {
  target: Target;
  // Programs that contain the symbol, and all of their files.
  scope: Program[];
  index?: SymbolIndex;
  symbol?: CSymbol;
  // Why the symbol cannot be renamed, although its uses are known.
  problem?: string;
};

export function placeName(files: Doc[], at: Occurrence) {
  for (const file of files) {
    const i = file.cells?.findIndex((c) => c.id === at.id) ?? -1;
    if (file.id !== at.id && i < 0) continue;
    const { source } = file.cells?.[i] ?? file;
    const line = source.slice(0, at.from).split("\n").length;
    return `${file.name}, ${i < 0 ? "" : `cell ${i + 1}, `}line ${line}`;
  }
  return "";
}

// Files that share a macro's name through the headers they include.
function connected(doc: Doc, name: string, list: Program[]) {
  const files = new Set([doc]);
  const scope = new Set<Program>();
  for (const file of files)
    for (const program of list) {
      if (scope.has(program) || !program.files.includes(file)) continue;
      scope.add(program);
      for (const other of program.files)
        if (mentions(other, name)) files.add(other);
    }
  return { files: [...files], scope: [...scope] };
}

// The words of the #define that contains this one, across continued lines.
function defineLine(doc: Doc, first: Occurrence) {
  const all = docWords(doc);
  const at = all.findIndex((w) => key(w) === key(first));
  const start = all.findLastIndex((w, i) => i <= at && w.defines);
  const end = all.findIndex(
    (w, i) =>
      i > start && (w.defines || w.directive !== "define" || w.id !== first.id),
  );
  return all.slice(start, end < 0 ? all.length : end);
}

function findParameter(doc: Doc, word: DocWord): Found {
  const occurrences = defineLine(doc, word).filter((w) => w.name === word.name);
  return {
    target: {
      name: word.name,
      kind: "macro parameter",
      occurrences,
      definitions: occurrences.slice(0, 1),
    },
    scope: [],
  };
}

function findMacro(
  doc: Doc,
  word: DocWord,
  list: Program[],
): Found | undefined {
  const { name } = word;
  if (word.parameter) return findParameter(doc, word);

  const near = connected(doc, name, list);
  const uses = near.files
    .flatMap(docWords)
    .filter((w) => w.name === name && !w.parameter && !w.header);
  const defines = uses.filter((w) => w.defines);
  if (defines.length) {
    // The preprocessor replaces a macro's name wherever it appears, whatever
    // the scope, so every use belongs to the same macro.
    const problem = librarySetting.test(name)
      ? t("Cannot rename {name}. A library reads this setting by name.", {
          name,
        })
      : libraryMacro.test(name) || isLibraryFunction(name)
        ? t("Cannot rename {name}. The C library uses this name too.", { name })
        : uses.some((w) => w.pasted)
          ? t(
              "Cannot safely rename {name}. A macro builds other text from it with ##.",
              { name },
            )
          : undefined;
    return {
      target: { name, kind: "macro", occurrences: uses, definitions: defines },
      scope: near.scope,
      problem,
    };
  }
}

function find(
  doc: Doc,
  id: string,
  offset: number,
  workspace: Doc[],
  undeclared = false,
): Found {
  // The caller's document can be newer than the workspace's copy.
  const files = [doc, ...workspace.filter((f) => f.id !== doc.id)].filter(
    (f) => isC(f) || setsOptions(f.name),
  );
  const word = wordAt(doc, id, offset);
  if (!word || keywords.has(word.name))
    throw Error(t("Place the caret on a name in your C code first."));
  const { name } = word;
  const list = programs(files);
  const macro = findMacro(doc, word, list);
  if (macro) return macro;

  const related = list.filter((p) => p.files.some((f) => mentions(f, name)));
  const index = new SymbolIndex(files, related);
  const here = index.places.get(key(word));
  let symbol: CSymbol | undefined = index.at(key(word));
  if (!symbol && here?.field) {
    const fields = unique(
      [...index.places.values()].flatMap((p) =>
        [...p.symbols]
          .filter((s) => s.kind === "field" && s.name === name)
          .map((s) => index.root(s)),
      ),
    );
    if (fields.length > 1)
      throw Error(
        t(
          "Several structures have a field called {name}, and the type of this expression is unknown. Start from the field's declaration.",
          { name },
        ),
      );
    symbol = fields[0];
  }
  if (!symbol && undeclared && here?.library)
    return findUndeclared(files, index, name);
  if (!symbol) {
    if (word.directive)
      throw Error(
        t(
          "{name} is not used through this line, so Clover cannot tell what it means. Start from its declaration.",
          { name },
        ),
      );
    throw Error(
      here
        ? t(
            "{name} is not declared in this workspace. It may come from a library.",
            { name },
          )
        : t(
            "Clover could not read the code around {name}. Resolve syntax errors there first.",
            { name },
          ),
    );
  }
  return describe(files, related, index, symbol, name);
}

// Code that lacks an include or a prototype still has somewhere to go. Only
// look at what another file could use, never at its private names.
function findUndeclared(files: Doc[], index: SymbolIndex, name: string): Found {
  const headers = files.filter((f) => f.name.endsWith(".h"));
  const definitions: Occurrence[] = headers.flatMap((f) =>
    docWords(f)
      .filter((w) => w.defines && w.name === name)
      .slice(0, 1),
  );
  for (const { token, symbols } of index.places.values()) {
    if (token.text !== name) continue;
    const shared = [...symbols].some(
      (s) =>
        s.definitions.some(
          (d) => d.part === token.part && d.from === token.from,
        ) &&
        !/^(field|label|parameter)$/.test(s.kind) &&
        (s.external || headers.some((h) => h.id === token.part)),
    );
    if (shared)
      definitions.push({
        id: token.part,
        from: token.from,
        to: token.from + name.length,
      });
  }
  if (!definitions.length)
    throw Error(
      t(
        "{name} is not declared in this workspace. It may come from a library.",
        { name },
      ),
    );
  return {
    target: { name, kind: "variable", occurrences: definitions, definitions },
    scope: [],
  };
}

function describe(
  files: Doc[],
  related: Program[],
  index: SymbolIndex,
  symbol: CSymbol,
  name: string,
): Found {
  const members = new Set(index.members(symbol));
  const own = new Set<string>();
  const unknownFields: string[] = [];
  let others = false;
  let library = false;
  const places = [...index.places].filter(([, p]) => p.token.text === name);
  for (const [at, p] of places) {
    if ([...p.symbols].some((s) => members.has(s))) {
      own.add(at);
      library ||= p.undeclared;
    }
  }
  const inScope = (id: string) => (program: Program) =>
    program.files.some(
      (f) => f.id === id || !!f.cells?.some((c) => c.id === id),
    );
  const ownParts = new Set(
    [...own].map((at) => index.places.get(at)!.token.part),
  );
  const scope = related.filter((p) =>
    [...ownParts].some((id) => inScope(id)(p)),
  );
  for (const [at, p] of places) {
    if (own.has(at) || !scope.some(inScope(p.token.part))) continue;
    if (p.field && !p.symbols.size) unknownFields.push(at);
    else others = true;
  }

  const text = unique(scope.flatMap((p) => p.files))
    .flatMap(docWords)
    .filter((w) => w.name === name && !w.parameter && !w.header);
  let problem: string | undefined;
  const unclear = (w: DocWord, why: string) => {
    problem ??= t("Cannot safely rename {name}. {why} ({files}).", {
      name,
      why,
      files: placeName(files, w),
    });
  };
  const isField = symbol.kind === "field";
  const occurrences = text.filter((w) => {
    if (own.has(key(w))) return true;
    if (unknownFields.includes(key(w))) {
      if (!isField) return false;
      if (!others) return true;
      unclear(w, t("Clover cannot tell which structure this field belongs to"));
      return false;
    }
    if (index.places.has(key(w))) return false;
    // Nothing explains this mention: an unused macro, a disabled block or code
    // with a syntax error. With one meaning in reach, it can only be this one.
    if (!others) return true;
    if (!w.directive && !disabled(files, w))
      unclear(w, t("The name has several meanings, and one use is unreadable"));
    return false;
  });

  const definitions = occurrences.filter((w) =>
    [...members].some((s) =>
      s.definitions.some((t) => t.part === w.id && t.from === w.from),
    ),
  );
  const generated = [...members].some((s) => index.generated.has(s));
  if (generated || [...own].some((at) => index.pasted.has(at)))
    problem ??= t(
      "Cannot safely rename {name}. A macro builds names from it with ##.",
      { name },
    );
  if (library)
    problem ??= t(
      "Cannot safely rename {name}. One use can also mean something that is not declared here.",
      { name },
    );
  if (!definitions.length && isLibraryFunction(name))
    problem ??= t("Cannot rename {name}. It belongs to the C library.", {
      name,
    });
  return {
    target: { name, kind: symbol.kind, occurrences, definitions },
    scope,
    index,
    symbol,
    problem,
  };
}

// Inside a block that Clover never compiles, such as #if 0.
export function disabled(files: Doc[], word: DocWord) {
  const part = files
    .flatMap((f) => [f, ...(f.cells ?? [])])
    .find((p) => p.id === word.id)!;
  let depth = 0;
  for (const line of part.source.slice(0, word.from).split("\n")) {
    const directive = /^\s*#\s*(\w+)\s*(.*)/.exec(line);
    if (!directive) continue;
    const [, keyword, value] = directive;
    if (depth) {
      if (/^if/.test(keyword)) depth++;
      else if (keyword === "endif") depth--;
      else if (/^el/.test(keyword) && depth === 1) depth = 0;
    } else if (
      (keyword === "if" && /^(0|defined\W+__cplusplus)\b/.test(value)) ||
      (keyword === "ifdef" && /^__cplusplus\b/.test(value))
    )
      depth = 1;
  }
  return depth > 0;
}

export function symbolAt(
  doc: Doc,
  id: string,
  offset: number,
  files: Doc[] = [],
  undeclared = false,
): Target {
  return find(doc, id, offset, files, undeclared).target;
}

export function replaceNames(
  doc: Doc,
  occurrences: Occurrence[],
  next: string,
): Doc {
  const rewrite = <T extends { id: string; source: string }>(unit: T): T => {
    const edits = occurrences
      .filter((o) => o.id === unit.id)
      .sort((a, b) => a.from - b.from);
    if (!edits.length) return unit;
    let source = "",
      cursor = 0;
    for (const edit of edits) {
      source += unit.source.slice(cursor, edit.from) + next;
      cursor = edit.to;
    }
    return { ...unit, source: source + unit.source.slice(cursor) };
  };
  if (!doc.cells) return rewrite(doc);
  const cells = doc.cells.map(rewrite);
  return cells.some((c, i) => c !== doc.cells![i])
    ? { ...doc, cells: editedCells(doc, cells) }
    : doc;
}

export type RenamePlan = {
  target: Target;
  // The documents the plan was made from, to notice later changes.
  files: Doc[];
  // Returns only the documents that change.
  apply: (next: string) => Doc[] | Promise<Doc[]>;
};

export function checkNewName(
  name: string,
  next: string,
  uses: number,
  language: Language,
) {
  if (next.length > 128 || (next.length - name.length) * uses > 3 * 1024 * 1024)
    throw Error(t("The new name or resulting change is too long."));
  if (
    !/^[a-zA-Z_]\w*$/.test(next) ||
    reserved(next, language) ||
    /^_[_A-Z]/.test(next)
  )
    throw Error(t("Enter a valid, non-reserved C identifier."));
  if (next === name) throw Error(t("Enter a different name."));
}

/** The macro at a place of a C++ program. Its rules are those of C. */
export function macroAt(doc: Doc, word: DocWord, list: Program[]) {
  const found = findMacro(doc, word, list);
  return (
    found && {
      ...found,
      plan: (files: Doc[], language: Language) =>
        planRename(doc, files, found, language),
    }
  );
}

export function prepareRename(
  doc: Doc,
  id: string,
  offset: number,
  workspace: Doc[] = [],
) {
  const found = find(doc, id, offset, workspace);
  if (found.problem) throw Error(found.problem);
  const files = [doc, ...workspace.filter((f) => f.id !== doc.id)].filter(isC);
  return planRename(doc, files, found, "c");
}

function planRename(
  doc: Doc,
  files: Doc[],
  { target, scope, index, symbol }: Found,
  language: Language,
) {
  const { name, kind, occurrences } = target;
  const inReach = unique([doc, ...scope.flatMap((p) => p.files)]);

  function apply(next: string) {
    checkNewName(name, next, occurrences.length, language);
    const rewritten = new Map(
      files.map((f) => [f, replaceNames(f, occurrences, next)]),
    );
    const changed = files.filter((f) => rewritten.get(f) !== f);
    const result = changed.map((f) => rewritten.get(f)!);
    const used = inReach.flatMap(docWords).filter((w) => w.name === next);
    if (kind === "macro parameter") {
      const inside = new Set(defineLine(doc, occurrences[0]).map(key));
      if (used.some((w) => inside.has(key(w))))
        throw Error(t("{next} is already used in this macro.", { next }));
      return result;
    }
    // A macro would replace the new name, or have its own meaning changed.
    const taken = kind === "macro" ? used[0] : used.find((w) => w.directive);
    if (taken)
      throw Error(
        t("{next} is already used ({files}). Choose another name.", {
          next,
          files: placeName(files, taken),
        }),
      );
    if (!index || !symbol) return result;

    // Read the new program and compare what every name means. An inner
    // declaration might intercept a renamed use, or the new name might capture
    // an existing one.
    const before = programs(files).filter((p) =>
      p.files.some((f) => mentions(f, name) || mentions(f, next)),
    );
    const after = files.map((f) => rewritten.get(f)!);
    const roots = new Set(before.map((p) => p.root.id));
    const old = new SymbolIndex(files, before);
    const fresh = new SymbolIndex(
      after,
      programs(after).filter((p) => roots.has(p.root.id)),
    );
    if (
      old.meanings.length !== fresh.meanings.length ||
      old.meanings.some((meaning, i) => meaning !== fresh.meanings[i])
    )
      throw Error(
        t(
          "{next} would cause a duplicate declaration or change which symbol a reference uses.",
          { next },
        ),
      );
    const unread = used.find((w) => !old.places.has(key(w)) && !w.parameter);
    if (unread)
      throw Error(
        t(
          "{next} appears in code Clover could not read ({files}). Choose another name.",
          { next, files: placeName(files, unread) },
        ),
      );
    const linked = index.members(symbol).some((s) => s.external);
    if (linked && isLibraryFunction(next))
      throw Error(
        t("{next} belongs to the C library. Choose another name.", { next }),
      );
    if (linked) {
      const list = programs(files).filter((p) =>
        p.files.some((f) => mentions(f, next)),
      );
      const place = [...new SymbolIndex(files, list).places.values()].find(
        (p) => p.token.text === next && [...p.symbols].some((s) => s.external),
      );
      if (place)
        throw Error(
          t(
            "{next} already names a function or variable that other files can use. Choose another name.",
            { next },
          ),
        );
    }
    return result;
  }
  return { target, files, apply };
}
