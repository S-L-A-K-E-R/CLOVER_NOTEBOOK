import type { Doc } from "../model.ts";
import { CParser, type CSymbol, type Meaning } from "./cParser.ts";
import {
  findHeader,
  includedNames,
  passes,
  placeOf,
  Preprocessor,
  type Token,
} from "./expand.ts";
import { includeFolders } from "../project/projectOptions.ts";
import { t } from "../i18n/translate.ts";

// A program is one .c file or notebook with every workspace header it reaches.
export type Program = { root: Doc; files: Doc[] };

const parts = (doc: Doc): { id: string; source: string }[] =>
  doc.cells?.filter((c) => c.kind !== "markdown") ?? [doc];
export const isC = (doc: Doc) => !!doc.cells || /\.[ch]$/.test(doc.name);

export function mentions(doc: Doc, name: string) {
  const pattern = new RegExp("\\b" + name + "\\b");
  return parts(doc).some((part) => pattern.test(part.source));
}

export function programs(files: Doc[]): Program[] {
  const reach = (root: Doc) => {
    const found = [root];
    const folders = includeFolders(files, root.name);
    for (const doc of found)
      for (const name of parts(doc).flatMap(includedNames)) {
        const header = findHeader(files, doc.name, name, folders);
        if (header && !found.includes(header)) found.push(header);
      }
    return { root, files: found };
  };
  const roots = files.filter((f) => isC(f) && !f.name.endsWith(".h"));
  const result = roots.map(reach);
  // A header that nothing includes yet is still worth reading on its own.
  const headers = files.filter((f) => f.name.endsWith(".h")).map(reach);
  for (const program of headers)
    if (!result.some((p) => p.files.includes(program.root)))
      result.push(program);
  return result;
}

type Place = {
  token: Token;
  symbols: Set<CSymbol>;
  // Also means something we have no declaration of.
  library: boolean;
  // The same, in a reading of the program that had no gaps.
  undeclared: boolean;
  field: boolean;
};

// Symbols that share a place in the source, such as a declaration in a header
// that two files include, are one symbol to the user.
export class SymbolIndex {
  readonly places = new Map<string, Place>();
  readonly pasted = new Set<string>();
  // What each name meant, in reading order, to compare before and after.
  readonly meanings: string[] = [];
  private readonly parents = new Map<CSymbol, CSymbol>();
  private readonly numbers = new Map<CSymbol, number>();
  // Names that ## produced. Nothing in the source spells them out.
  readonly generated = new Set<CSymbol>();

  constructor(files: Doc[], list: Program[]) {
    const size = list.reduce(
      (n, p) =>
        n +
        p.files.reduce(
          (m, f) => m + parts(f).reduce((k, c) => k + c.source.length, 0),
          0,
        ),
      0,
    );
    if (size > 4 * 1024 * 1024)
      throw Error(t("Symbol tools support up to 4 MiB of connected C code."));
    const linked = new Map<string, CSymbol[]>();
    for (const program of list) {
      const count = passes(program.files.flatMap(parts));
      for (let pass = 0; pass < count; pass++)
        for (const [name, symbol] of this.read(files, program.root, pass))
          if (symbol.external)
            linked.set(name, [...(linked.get(name) ?? []), symbol]);
    }
    // A file that only declares a name gets it from the file that defines it.
    // Two files that both define it are separate programs.
    for (const symbols of linked.values()) {
      const waiting = symbols.filter((s) => !s.definitions.length);
      for (const symbol of waiting)
        for (const other of symbols) this.join(symbol, other);
    }
  }

  private unknown: Place[] = [];
  private read(files: Doc[], root: Doc, pass: number) {
    this.unknown = [];
    const preprocessor = new Preprocessor(
      files,
      pass,
      includeFolders(files, root.name),
    );
    const parser = new CParser(
      {
        use: (token, meaning) => this.use(token, meaning),
        join: (a, b) => this.join(a, b),
      },
      !!root.cells,
    );
    if (root.cells) {
      // The notebook runner puts Declarations and includes before main.
      for (const cell of root.cells)
        if (cell.kind === "declarations")
          parser.file(preprocessor.read(cell, root.name));
      for (const cell of root.cells) {
        if (cell.kind !== "code") continue;
        const headers: Token[] = [];
        const tokens = preprocessor.read(cell, root.name, headers);
        if (headers.length) parser.header(headers);
        parser.cell(tokens);
      }
    } else parser.file(preprocessor.read(root, root.name));
    for (const place of preprocessor.pasted) this.pasted.add(place);
    if (!parser.incomplete)
      for (const place of this.unknown) place.undeclared = true;
    return parser.linked;
  }

  private use(token: Token, meaning: Meaning) {
    const symbol = typeof meaning === "string" ? undefined : meaning;
    if (symbol && !this.numbers.has(symbol))
      this.numbers.set(symbol, this.numbers.size);
    this.meanings.push(
      symbol ? String(this.numbers.get(symbol)) : (meaning as string),
    );
    if (token.from < 0) {
      if (symbol) this.generated.add(symbol);
      return;
    }
    const key = placeOf(token);
    let place = this.places.get(key);
    if (!place) {
      place = {
        token,
        symbols: new Set(),
        library: false,
        undeclared: false,
        field: false,
      };
      this.places.set(key, place);
    }
    if (symbol) {
      const [first] = place.symbols;
      if (first) this.join(first, symbol);
      place.symbols.add(symbol);
    } else {
      place[meaning as "library" | "field"] = true;
      if (meaning === "library") this.unknown.push(place);
    }
  }

  root(symbol: CSymbol): CSymbol {
    let top = symbol;
    while (this.parents.has(top)) top = this.parents.get(top)!;
    if (top !== symbol) this.parents.set(symbol, top);
    return top;
  }
  private join(a: CSymbol, b: CSymbol) {
    const [x, y] = [this.root(a), this.root(b)];
    if (x !== y) this.parents.set(y, x);
  }

  at(place: string): CSymbol | undefined {
    const [symbol] = this.places.get(place)?.symbols ?? [];
    return symbol && this.root(symbol);
  }
  // Every symbol joined to this one.
  members(symbol: CSymbol) {
    const top = this.root(symbol);
    const found = new Set<CSymbol>();
    for (const { symbols } of this.places.values())
      for (const s of symbols) if (this.root(s) === top) found.add(s);
    return [...found];
  }
}
