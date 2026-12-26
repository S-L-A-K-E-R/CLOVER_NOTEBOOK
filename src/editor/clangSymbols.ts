// What a name means in C++. Templates, overloads and lookup in classes are too
// much for a parser of our own, so Clang reads the programs. clangTree.ts reads
// its answer, which names every declaration and most uses. For the rest, such
// as the name of a type, this asks again with the declarations renamed: each
// place that then fails meant one of them.
import { languageOf, isCodeFile, isHeader, isSource } from "../language.ts";
import type { Language } from "../language.ts";
import type { Doc } from "../model.ts";
import { cellIndex, planNotebook } from "../notebook.ts";
import { resolveInclude, resolvePath } from "../paths.ts";
import { includeFolders, setsOptions } from "../project/projectOptions.ts";
import type { Source } from "../runtime/protocol.ts";
import { includesOf } from "../userLibraries/library.ts";
import { t } from "../i18n/translate.ts";
import { programPath } from "../workspace.ts";
import {
  readTree,
  type Declaration,
  type Spot,
  type Tree,
} from "./clangTree.ts";
import { cToken, docWords, words, type DocWord } from "./preprocessor.ts";
import {
  checkNewName,
  disabled,
  macroAt,
  placeName,
  reserved,
  replaceNames,
  type RenamePlan,
  type Target,
} from "./symbols.ts";
import { mentions, type Program } from "./symbolIndex.ts";

export type Look = {
  fileName: string;
  code: string;
  files: Source[];
  language: Language;
  // Only the mistakes, or everything that Clang understood.
  only?: "mistakes";
};
/** Has Clang look at a program and returns what it prints. */
export type Understand = (look: Look) => Promise<string>;

const isCode = (file: Doc) =>
  !!file.cells || (!file.bytes && isCodeFile(file.name));
const isRead = (file: Doc) => isCode(file) || setsOptions(file.name);
const partsOf = (doc: Doc): { id: string; source: string }[] =>
  doc.cells?.filter((cell) => cell.kind !== "markdown") ?? [doc];

function codePrograms(files: Doc[]): Program[] {
  const headers = new Map(
    files.filter((f) => isHeader(f.name)).map((f) => [f.name, f]),
  );
  const reach = (root: Doc) => {
    const found = [root];
    const folders = includeFolders(files, root.name);
    for (const doc of found)
      for (const { source } of partsOf(doc))
        for (const { name } of includesOf(source)) {
          const header = resolveInclude(headers, doc.name, name, folders);
          if (header && !found.includes(header)) found.push(header);
        }
    return { root, files: found };
  };
  const list = files.filter((f) => f.cells || isSource(f.name)).map(reach);
  // A header that nothing includes yet is still worth reading on its own.
  for (const header of [...headers.values()].map(reach))
    if (!list.some((program) => program.files.includes(header.root)))
      list.push(header);
  return list;
}

/** Whether this name is used in C++, so that only Clang can explain it. */
export function needsClang(doc: Doc, files: Doc[]) {
  if (languageOf(doc, files) === "c++") return true;
  const code = [doc, ...files.filter((f) => f.id !== doc.id)].filter(isRead);
  return codePrograms(code).some(
    (program) =>
      program.files.includes(doc) && languageOf(program.root, files) === "c++",
  );
}

const placeKey = (id: string, from: number) => "@" + id + ":" + from;

/** Finds the places in the source for what Clang says about a program. */
class Reading {
  private readonly parts = new Map<string, { id: string; source: string }>();
  private readonly rows = new Map<string, number[]>();

  constructor({ root, files }: Program) {
    for (const file of files) {
      if (!file.cells) this.parts.set(resolvePath(file.name), file);
      else if (file === root)
        file.cells.forEach((cell, i) => this.parts.set("cell " + i, cell));
    }
  }
  at({ file, line, column }: Spot) {
    const cell = cellIndex(file);
    const part = this.parts.get(cell === undefined ? file : "cell " + cell);
    if (!part) return;
    let starts = this.rows.get(part.id);
    if (!starts) {
      starts = [0];
      for (const { index } of part.source.matchAll(/\n/g))
        starts.push(index + 1);
      this.rows.set(part.id, starts);
    }
    const start = starts[line - 1];
    if (start === undefined) return;
    // Clang counts bytes.
    let bytes = column - 1;
    let offset = start;
    while (bytes > 0 && offset < part.source.length) {
      const code = part.source.codePointAt(offset)!;
      bytes -= code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
      offset += code < 0x10000 ? 1 : 2;
    }
    return { id: part.id, source: part.source, offset };
  }
}

const wordFrom = (source: string, offset: number) =>
  /^\w*/.exec(source.slice(offset, offset + 256))![0];

// The start of "area" in "geo::Shape<int>::area".
function lastName(source: string, offset: number) {
  const step = /\s*(?:::\s*)?(?:template\s+)?/y;
  let at = offset;
  for (;;) {
    step.lastIndex = at;
    at += step.exec(source)![0].length;
    const word = wordFrom(source, at);
    let next = at + word.length;
    if (source[next] === "<") {
      let depth = 0;
      let end = next;
      do {
        if (source[end] === "<") depth++;
        else if (source[end] === ">") depth--;
        else if (/[;{]/.test(source[end])) break;
        end++;
      } while (depth && end < source.length);
      if (!depth) next = end;
    }
    if (!word || !/^\s*::\s*[\w~]/.test(source.slice(next, next + 80)))
      return at;
    at = next;
  }
}

// Clang does not list the "k" of a lambda such as [k = 3](int n) { … }.
function captureOf(source: string, use: number, name: string) {
  const start = Math.max(0, use - 4000);
  const captures = new RegExp(
    `\\[(?:[^\\[\\];]*,)?\\s*&?\\s*(?:\\.{3}\\s*)?(?=${name}\\s*[={(])`,
    "g",
  );
  const last = [...source.slice(start, use).matchAll(captures)].at(-1);
  return last && start + last.index + last[0].length;
}

class Groups {
  private readonly parents = new Map<string, string>();
  root(node: string): string {
    let top = node;
    for (let up; (up = this.parents.get(top));) top = up;
    if (top !== node) this.parents.set(node, top);
    return top;
  }
  join(a: string, b: string) {
    const [x, y] = [this.root(a), this.root(b)];
    if (x !== y) this.parents.set(y, x);
  }
}

const isStructor = (kind: string) =>
  /^CXX(Constructor|Destructor|DeductionGuide)Decl$/.test(kind);
const isRecord = (kind: string) =>
  /Record|^ClassTemplate|^EnumDecl$/.test(kind);
const kinds: [RegExp, Target["kind"]][] = [
  [/^(Function|CXX(Method|Constructor|Destructor))/, "function"],
  [/^EnumConstant/, "constant"],
  [/^(Record|CXXRecord|ClassTemplate|Enum|Namespace|Concept)/, "tag"],
  [/^(Typedef|TypeAlias|TemplateT)/, "typedef"],
  [/^Field/, "field"],
  [/^ParmVar/, "parameter"],
];

function scopeOf({ parent }: Declaration) {
  let scope = parent;
  while (scope?.kind.endsWith("TemplateDecl")) scope = scope.parent;
  return scope;
}

const depth = (text: string) =>
  text.replace(/[^<]/g, "").length -
  text.replace(/->/g, "").replace(/[^>]/g, "").length;

// Behind the ";" or the body of what starts here
function endOfDeclaration(source: string, from: number) {
  let open = 0;
  for (const { 0: token, index } of source
    .slice(from)
    .matchAll(new RegExp(cToken))) {
    if (/^[({[]$/.test(token)) open++;
    else if (/^[)}\]]$/.test(token)) {
      open--;
      if (!open && token === "}") return from + index;
    } else if (token === ";" && !open) return from + index;
  }
  return source.length;
}

type Known = { kind: string; definition: boolean; node: string };

/** Everything that one name means in the programs that mention it. */
class Meanings {
  // Declarations of one thing, and what has to be renamed with it as well.
  private readonly same = new Groups();
  private readonly together = new Groups();
  // The numbers of what a place declares or uses.
  private readonly meant = new Map<string, Set<string>>();
  private readonly declared = new Map<string, Known[]>();
  // Members of a type that is still open.
  private readonly open = new Set<string>();
  private readonly fromLibrary: string[] = [];
  private readonly failing = new Set<string>();
  // Places that no declaration or use explains.
  private readonly assigned = new Map<string, string>();
  readonly unread = new Set<string>();
  private legible = false;
  readonly words: DocWord[];
  readonly trees: Tree[] = [];
  readonly files: Doc[];
  readonly programs: Program[];
  readonly name: string;
  private readonly understand: Understand;

  constructor(
    files: Doc[],
    programs: Program[],
    name: string,
    understand: Understand,
  ) {
    this.files = files;
    this.programs = programs;
    this.name = name;
    this.understand = understand;
    this.words = [...new Set(programs.flatMap((p) => p.files))]
      .flatMap(docWords)
      .filter((w) => w.name === name && !w.parameter && !w.header);
  }

  async read() {
    for (const [i, program] of this.programs.entries()) {
      const tree = readTree(await this.look(program, this.files));
      this.trees.push(tree);
      this.add(i, program, tree);
    }
    await this.findRest();
  }

  private look(program: Program, files: Doc[], only?: "mistakes") {
    const now = new Map(files.map((f) => [f.id, f]));
    const root = now.get(program.root.id)!;
    const language = languageOf(root, files);
    return this.understand({
      fileName: programPath(root),
      code: root.cells
        ? planNotebook(root.cells, undefined, [], root.executionMode, {
            language,
          }).source
        : root.source,
      files: files
        .filter((f) => f.id !== root.id && isHeader(f.name))
        .map((f) => ({ path: f.name, content: f.source })),
      language,
      only,
    });
  }

  private add(number: number, program: Program, tree: Tree) {
    const { name, same, together } = this;
    const reading = new Reading(program);
    const node = (id: string) => number + ":" + id;
    const mean = (place: string, id: string) => {
      const known = this.meant.get(place);
      if (known) known.add(id);
      else this.meant.set(place, new Set([id]));
    };
    const joinBoth = (a: string, b: string) => {
      same.join(a, b);
      together.join(a, b);
    };
    const tags: [Declaration, string][] = [];
    const others: [Declaration, string][] = [];
    const isC = languageOf(program.root, this.files) === "c";
    // Clang gives what it made up the position of a name nearby.
    const nameless = new Set<string>();
    for (const declaration of tree.declarations) {
      const { id, kind, spot, parent, about, implicit } = declaration;
      const me = node(id);
      for (const other of declaration.same) joinBoth(me, node(other));
      for (const other of declaration.overrides) {
        together.join(me, node(other));
        this.fromLibrary.push(node(other));
      }
      if (implicit) {
        // The name of a class is also a member of it.
        if (parent && isRecord(kind)) joinBoth(node(parent.id), me);
        if (parent && isStructor(kind)) together.join(node(parent.id), me);
        continue;
      }
      nameless.add(id);
      // It only passes on what it names. See the uses.
      if (/^Using(Decl|Shadow|Enum|Pack)/.test(kind)) continue;
      const found = spot && reading.at(spot);
      if (!found) continue;
      const start =
        found.source[found.offset] === "~"
          ? found.offset +
            1 +
            /^\s*/.exec(found.source.slice(found.offset + 1))![0].length
          : found.offset;
      if (wordFrom(found.source, start) !== name) continue;
      // A parameter without a name points at the word after its type.
      if (
        !new RegExp(`(^|[^\\w'])${name}\\b`).test(about.replace(/'[^']*'/g, ""))
      )
        continue;
      nameless.delete(id);
      const place = placeKey(found.id, start);
      mean(place, me);
      joinBoth(me, place);
      const known = { kind, definition: declaration.definition, node: me };
      const already = this.declared.get(place);
      if (already) already.push(known);
      else this.declared.set(place, [known]);
      if (isStructor(kind) && parent) together.join(node(parent.id), me);
      else if (isRecord(kind)) tags.push([declaration, me]);
      if (
        /^(CXXDeductionGuide|ClassTemplatePartialSpecialization)Decl$/.test(
          kind,
        ) ||
        (/^(Typedef|TypeAlias)Decl$/.test(kind) &&
          new RegExp(`'(struct|class|union|enum)? ?${name}'`).test(about))
      )
        others.push([declaration, me]);
      const key = linkedAs(declaration, name, isC);
      if (key) joinBoth(me, key);
    }
    // typedef struct Node { … } Node; and Node(int) -> Node<int>;
    for (const [other, me] of others)
      for (const [tag, it] of tags)
        if (scopeOf(other) === scopeOf(tag)) together.join(it, me);

    const listed = new Set(tree.declarations.map(({ id }) => id));
    // What the template itself says counts more than its copies.
    const settled = new Set<string>();
    const uses = [
      ...tree.uses.filter((use) => !use.instance),
      ...tree.uses.filter((use) => use.instance),
    ];
    for (const use of uses) {
      // Clang also lists what it calls by itself, such as await_ready().
      if (use.called !== undefined && use.called !== name) continue;
      const from = reading.at(use.from);
      if (!from) continue;
      let start = from.offset;
      if (use.form === "name") start = lastName(from.source, start);
      if (use.form === "member") {
        const to = reading.at(use.to);
        if (!to || to.id !== from.id) continue;
        start = to.offset;
        // In "list.get<int>()" the end is the ">".
        if (from.source[start] === ">")
          start =
            words(from.source.slice(from.offset, to.offset)).findLast(
              (w) => w.name === name,
            )?.from ?? -1;
        if (start !== to.offset && start >= 0) start += from.offset;
      }
      if (use.form === "label")
        start += /^goto\s+/.exec(from.source.slice(start))?.[0].length ?? 0;
      if (start < 0 || wordFrom(from.source, start) !== name) continue;
      const place = placeKey(from.id, start);
      if (!use.ids.length) this.open.add(place);
      if (use.instance && settled.has(place)) continue;
      if (!use.instance && use.ids.length) settled.add(place);
      for (const id of use.ids) {
        if (nameless.has(id)) continue;
        const me = node(use.scope ? use.scope + id : id);
        if (use.form === "name" && !listed.has(id)) {
          const capture = captureOf(from.source, start, name);
          if (capture !== undefined) {
            const at = placeKey(from.id, capture);
            mean(at, me);
            joinBoth(me, at);
            this.declared.set(at, [
              { kind: "Capture", definition: true, node: me },
            ]);
          }
        }
        mean(place, me);
        if (use.form === "label") {
          joinBoth(me, place);
          this.declared.set(place, [
            { kind: "Label", definition: start === from.offset, node: me },
          ]);
        }
      }
    }
    for (const { spot, message } of tree.mistakes)
      for (const place of this.wordsNear(reading, spot, message, name))
        this.failing.add(place);
  }

  private wordsNear(
    reading: Reading,
    spot: Spot,
    message: string,
    name: string,
  ) {
    const found = reading.at(spot);
    if (!found) return [];
    const { source, offset, id } = found;
    if (wordFrom(source, offset) === name) return [placeKey(id, offset)];
    if (!message.includes(`'${name}'`)) return [];
    const end = source.indexOf("\n", offset);
    const next = words(source.slice(offset, end < 0 ? undefined : end)).find(
      (w) => w.name === name,
    );
    return next ? [placeKey(id, offset + next.from)] : [];
  }

  private placeOf = (word: DocWord) => placeKey(word.id, word.from);
  // The things of the workspace with this name
  private entities() {
    return [
      ...new Set([...this.declared.keys()].map((p) => this.together.root(p))),
    ];
  }

  /** The thing at this place, if it is one of the workspace. */
  group(place: string) {
    const known = this.assigned.get(place);
    if (known) return this.together.root(known);
    const all = new Set(this.entities());
    for (const node of this.meant.get(place) ?? []) {
      const root = this.together.root(node);
      if (all.has(root)) return root;
    }
  }

  private async findRest() {
    this.addTemplateNames();
    let rest = this.words.filter((w) => !this.meant.has(this.placeOf(w)));
    const all = this.entities();
    if (!rest.length || !all.length) return;
    const fresh = (i: number) => `clover_name_${i}`;
    // Places that fail once these have another name
    const failing = (renamed: Set<number>) => {
      const names = new Map<string, string>();
      for (const word of this.words) {
        const place = this.placeOf(word);
        const root = this.group(place);
        const i = root === undefined ? -1 : all.indexOf(root);
        if (renamed.has(i)) names.set(place, fresh(i));
      }
      return this.failures(names, rest);
    };
    const everything = new Set(all.keys());
    for (let round = 0; round < 6 && rest.length; round++) {
      const ours = await failing(everything);
      if (!ours.size) break;
      const found = new Map([...ours].map((place) => [place, 0]));
      // Each bit of the number of the one that it means
      for (let bit = 1; bit < all.length; bit *= 2) {
        const [zeros, ones] = [0, bit].map(
          (value) =>
            new Set([...everything].filter((i) => (i & bit) === value)),
        );
        const without = await failing(ones);
        const instead = await failing(zeros);
        for (const [place, value] of found) {
          if (without.has(place) === instead.has(place)) found.delete(place);
          else if (without.has(place)) found.set(place, value | bit);
        }
      }
      for (const [place, i] of found)
        if (all[i]) this.assigned.set(place, all[i]);
      rest = rest.filter((w) => !this.assigned.has(this.placeOf(w)));
      if (!found.size) break;
    }
    if (!rest.length) return;
    // Who reads the others means something of a library. Nobody reads the ones
    // that a condition switches off.
    const nobody = "clover_nobody";
    const legible = await this.failures(
      new Map(rest.map((w) => [this.placeOf(w), nobody])),
      rest,
    );
    this.legible = legible.size > 0;
    for (const word of rest)
      if (!legible.has(this.placeOf(word))) this.unread.add(this.placeOf(word));
  }

  // Clang does not list the T of a member that is written outside of its class:
  // template <class T> T Box<T>::get() { … }
  private addTemplateNames() {
    const sources = new Map(
      this.files.flatMap(partsOf).map(({ id, source }) => [id, source]),
    );
    for (const word of this.words) {
      const place = this.placeOf(word);
      if (this.meant.has(place) || word.directive) continue;
      const source = sources.get(word.id)!;
      const start = source.lastIndexOf("template", word.from);
      if (start < 0) continue;
      const before = source.slice(start, word.from);
      if (
        !/^template\s*<[^;{}()]*[\w.>*&]\s+$/.test(before) ||
        !/^\s*[,>=]/.test(source.slice(word.to)) ||
        depth(before) !== 1
      )
        continue;
      const end = endOfDeclaration(source, word.to);
      const node = "template " + place;
      this.together.join(node, place);
      this.same.join(node, place);
      this.declared.set(place, [
        { kind: "TemplateTypeParm", definition: true, node },
      ]);
      for (const other of this.words) {
        const at = this.placeOf(other);
        if (
          other.id !== word.id ||
          other.from < word.from ||
          other.from > end ||
          this.meant.has(at) ||
          /(\.|->|::)\s*$/.test(source.slice(0, other.from).slice(-40))
        )
          continue;
        this.meant.set(at, new Set([node]));
      }
    }
  }

  /** Which of these words Clang complains about when others are renamed. */
  private async failures(names: Map<string, string>, watched: DocWord[]) {
    const edits = new Map<string, { from: number; name: string }[]>();
    for (const word of this.words) {
      const name = names.get(this.placeOf(word));
      if (name)
        edits.set(word.id, [
          ...(edits.get(word.id) ?? []),
          { from: word.from, name },
        ]);
    }
    const files = this.files.map((file) => {
      const rewrite = <T extends { id: string; source: string }>(
        unit: T,
      ): T => {
        let source = "";
        let from = 0;
        for (const edit of edits.get(unit.id) ?? []) {
          source += unit.source.slice(from, edit.from) + edit.name;
          from = edit.from + this.name.length;
        }
        return from
          ? { ...unit, source: source + unit.source.slice(from) }
          : unit;
      };
      return file.cells
        ? { ...file, cells: file.cells.map(rewrite) }
        : rewrite(file);
    });
    const before = (id: string, offset: number) => {
      let shift = 0;
      for (const edit of edits.get(id) ?? []) {
        if (edit.from + shift >= offset) break;
        shift += edit.name.length - this.name.length;
      }
      return offset - shift;
    };
    const byId = new Map(files.map((f) => [f.id, f]));
    const left = new Set(watched.map(this.placeOf));
    const result = new Set<string>();
    for (const program of this.programs) {
      const here = program.files
        .flatMap(docWords)
        .map(this.placeOf)
        .filter((place) => left.has(place));
      if (!here.length) continue;
      const now = {
        root: byId.get(program.root.id)!,
        files: program.files.map((f) => byId.get(f.id)!),
      };
      const reading = new Reading(now);
      const { mistakes } = readTree(
        await this.look(program, files, "mistakes"),
      );
      for (const { spot, message } of mistakes)
        for (const spelled of new Set([this.name, ...names.values()]))
          for (const place of this.wordsNear(reading, spot, message, spelled)) {
            const [, id, offset] = /^@(.*):(\d+)$/.exec(place)!;
            const original = placeKey(id, before(id, Number(offset)));
            if (here.includes(original) && !this.failing.has(original))
              result.add(original);
          }
      for (const place of here) left.delete(place);
    }
    return result;
  }

  describe(place: string): Target & { problem?: string } {
    const { name } = this;
    const group = this.group(place);
    if (group === undefined && this.open.has(place))
      throw Error(
        t(
          "Several structures have a field called {name}, and the type of this expression is unknown. Start from the field's declaration.",
          { name },
        ),
      );
    if (group === undefined)
      throw Error(
        this.unread.has(place) || this.failing.has(place)
          ? t(
              "Clover could not read the code around {name}. Resolve syntax errors there first.",
              { name },
            )
          : t(
              "{name} is not declared in this workspace. It may come from a library.",
              { name },
            ),
      );
    const all = new Set(this.entities());
    let problem: string | undefined;
    const unclear = (word: DocWord, why: string) => {
      problem ??= t("Cannot safely rename {name}. {why} ({files}).", {
        name,
        why,
        files: placeName(this.files, word),
      });
    };
    // With one meaning in reach, a place that nobody reads can only be this one.
    let libraryToo = this.legible;
    for (const nodes of this.meant.values())
      for (const node of nodes)
        libraryToo ||= !all.has(this.together.root(node));
    const alone = all.size === 1 && !libraryToo;
    const known = [...this.declared]
      .filter(([p]) => this.together.root(p) === group)
      .flatMap(([p, list]) => list.map((one) => ({ ...one, place: p })));
    const isMember = known.some((one) => /^(Field|CXXMethod)/.test(one.kind));
    const occurrences = this.words.filter((word) => {
      const at = this.placeOf(word);
      const roots = [...(this.meant.get(at) ?? [])].map((n) =>
        this.together.root(n),
      );
      if (this.assigned.has(at)) return this.group(at) === group;
      if (roots.length) {
        if (!roots.includes(group)) return false;
        if (roots.some((root) => root !== group))
          unclear(word, t("One use there can mean several things"));
        return true;
      }
      if (this.open.has(at)) {
        if (isMember)
          unclear(
            word,
            t("Clover cannot tell which structure this field belongs to"),
          );
        return isMember && alone;
      }
      if (!this.unread.has(at)) return false;
      if (alone) return true;
      if (!word.directive && !disabled(this.files, word))
        unclear(
          word,
          t("The name has several meanings, and one use is unreadable"),
        );
      return false;
    });
    const declaredHere = new Set(
      [...this.declared.keys()].map((p) => this.same.root(p)),
    );
    if (
      this.fromLibrary.some(
        (node) =>
          this.together.root(node) === group &&
          !declaredHere.has(this.same.root(node)),
      )
    )
      problem ??= t(
        "Cannot rename {name}. It replaces a function of a library.",
        { name },
      );

    // Go to what this place means, not to all that is renamed with it.
    const roots = new Set(
      [...(this.meant.get(place) ?? [])].map((n) => this.same.root(n)),
    );
    let exact = known.filter((one) => roots.has(this.same.root(one.node)));
    if (!exact.length)
      exact = known.filter((one) => !isStructor(one.kind)) ?? known;
    const main = exact.find((one) => one.definition) ?? exact[0] ?? known[0];
    const defining = new Set(
      exact.filter((one) => one.definition).map((one) => one.place),
    );
    return {
      name,
      kind: kinds.find(([kind]) => kind.test(main.kind))?.[1] ?? "variable",
      occurrences,
      definitions: occurrences.filter((w) => defining.has(this.placeOf(w))),
      problem,
    };
  }
}

// How the linker knows it, for declarations in different files.
function linkedAs(declaration: Declaration, name: string, isC: boolean) {
  const { kind, about } = declaration;
  if (!/^(Function|Var)Decl$/.test(kind)) return;
  const outside = about.replace(/'[^']*'/g, "''");
  if (/ static\b/.test(outside)) return;
  if (
    kind === "VarDecl" &&
    /'const [^*]*'/.test(about) &&
    !/ extern\b/.test(outside)
  )
    return;
  let path = "";
  let plain = isC;
  for (let around = declaration.parent; around; around = around.parent) {
    if (around.kind === "LinkageSpecDecl") plain ||= /^C\b/.test(around.about);
    else if (around.kind === "NamespaceDecl") {
      const space = /^(?:\w+ )*?(\w+)( inline)?$/.exec(around.about)?.[1];
      if (!space) return;
      path = space + "::" + path;
    } else if (around.kind !== "TranslationUnitDecl") return;
  }
  const type = /'([^']*)'/.exec(about)?.[1];
  return plain || kind === "VarDecl"
    ? "linked " + path + name
    : "linked " + path + name + " " + type;
}

function search(doc: Doc, id: string, offset: number, workspace: Doc[]) {
  // The caller's document can be newer than the workspace's copy.
  const files = [doc, ...workspace.filter((f) => f.id !== doc.id)].filter(
    isRead,
  );
  const word = docWords(doc).find(
    (w) => w.id === id && w.from <= offset && offset <= w.to && !w.header,
  );
  if (!word || reserved(word.name, "c++"))
    throw Error(t("Place the caret on a name in your C++ code first."));
  const list = codePrograms(files);
  return { files, word, list, macro: macroAt(doc, word, list) };
}

async function meaningsOf(
  files: Doc[],
  list: Program[],
  name: string,
  understand: Understand,
) {
  const related = list.filter((p) => p.files.some((f) => mentions(f, name)));
  const meanings = new Meanings(files, related, name, understand);
  await meanings.read();
  return meanings;
}

export async function clangSymbolAt(
  doc: Doc,
  id: string,
  offset: number,
  workspace: Doc[],
  understand: Understand,
): Promise<Target> {
  const { files, word, list, macro } = search(doc, id, offset, workspace);
  if (macro) return macro.target;
  const meanings = await meaningsOf(files, list, word.name, understand);
  return meanings.describe(placeKey(id, word.from));
}

// The names are different on purpose, and so is the length of a text made
// from one, as in assert.
const withoutNames = (shape: string[], names: RegExp) =>
  shape.map((row) =>
    row.replace(names, "§").replace(/char ?\[\d+\]/g, "char[]"),
  );

export async function prepareClangRename(
  doc: Doc,
  id: string,
  offset: number,
  workspace: Doc[],
  understand: Understand,
): Promise<RenamePlan> {
  const { files, word, list, macro } = search(doc, id, offset, workspace);
  const { name } = word;
  if (macro) {
    if (macro.problem) throw Error(macro.problem);
    return macro.plan(files, "c++");
  }
  const meanings = await meaningsOf(files, list, name, understand);
  const { problem, ...target } = meanings.describe(placeKey(id, word.from));
  for (const [i, tree] of meanings.trees.entries()) {
    const [first] = tree.mistakes;
    if (!first) continue;
    const program = meanings.programs[i];
    const at = new Reading(program).at(first.spot);
    throw Error(
      t("Correct the mistake in {place} first: {message}", {
        place: at
          ? placeName(files, { id: at.id, from: at.offset, to: at.offset })
          : program.root.name,
        message: first.message,
      }),
    );
  }
  if (problem) throw Error(problem);

  async function apply(next: string) {
    const { occurrences } = target;
    checkNewName(name, next, occurrences.length, "c++");
    const taken = meanings.programs
      .flatMap((p) => p.files)
      .flatMap(docWords)
      .find((w) => w.name === next && w.directive && !w.header);
    if (taken)
      throw Error(
        t("{next} is already used ({files}). Choose another name.", {
          next,
          files: placeName(files, taken),
        }),
      );
    const rewritten = files.map((f) => replaceNames(f, occurrences, next));
    // The new program has to mean the same in every detail.
    const related = codePrograms(rewritten).filter((p) =>
      p.files.some((f) => mentions(f, next)),
    );
    const after = await meaningsOf(
      rewritten,
      codePrograms(rewritten),
      next,
      understand,
    );
    const names = new RegExp(`\\b(${name}|${next})\\b`, "g");
    const old = new Map(
      meanings.programs.map((p, i) => [p.root.id, meanings.trees[i]]),
    );
    const refuse = () =>
      Error(
        t(
          "{next} would cause a duplicate declaration or change which symbol a reference uses.",
          { next },
        ),
      );
    for (const [i, { root }] of related.entries()) {
      const before = old.get(root.id);
      if (!before) continue;
      const tree = after.trees[i];
      const [mistake] = tree.mistakes;
      if (mistake)
        throw Error(
          t("With {next}, the program would no longer compile: {message}", {
            next,
            message: mistake.message,
          }),
        );
      const [a, b] = [before, tree].map((one) =>
        withoutNames(one.shape, names),
      );
      if (a.length !== b.length || a.some((row, at) => row !== b[at]))
        throw refuse();
    }
    // In another file, the new name can already be a function that is linked.
    const [first] = occurrences;
    const moved = occurrences.filter(
      (o) => o.id === first.id && o.from < first.from,
    ).length;
    const found = after.describe(
      placeKey(first.id, first.from + moved * (next.length - name.length)),
    );
    if (found.occurrences.length !== occurrences.length) throw refuse();
    return rewritten.filter((f, i) => f !== files[i]);
  }
  return { target, files, apply };
}
