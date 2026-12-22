import type { Token } from "./expand.ts";

// Reads C declarations, statements and expressions far enough to know what
// every name refers to. The editor's C++ grammar cannot tell which structure a
// field belongs to, and misreads C that is not C++.

export type SymbolKind =
  | "variable"
  | "parameter"
  | "function"
  | "typedef"
  | "constant"
  | "tag"
  | "field"
  | "label";
export type CSymbol = {
  kind: SymbolKind;
  name: string;
  type?: Type;
  // Set when another file can see the symbol through the linker.
  external: boolean;
  // Real definitions, as opposed to prototypes, extern and forward references.
  definitions: Token[];
};
type RecordType = {
  fields: Map<string, CSymbol>;
  // In order, for initializers without names. An unnamed member is its type.
  members: (CSymbol | RecordType)[];
  union: boolean;
};
export type Type =
  | { is: "number" }
  // Declared by a library, whose fields are not ours.
  | { is: "library" }
  | { is: "record"; record: RecordType }
  | { is: "pointer"; to?: Type; array?: boolean }
  | { is: "function"; returns?: Type };

// What a name turned out to be. "library" was declared nowhere in the program,
// and "field" is a member of something whose type is unknown.
export type Meaning = CSymbol | "library" | "field";
export type Report = {
  use: (token: Token, meaning: Meaning) => void;
  // Both symbols must keep the same name.
  join: (a: CSymbol, b: CSymbol) => void;
};

class Unreadable extends Error {}

type Names = Map<string, CSymbol>;
class Scope {
  readonly parent?: Scope;
  readonly names: Names = new Map();
  readonly tags: Names = new Map();
  readonly prototype: boolean;
  constructor(parent?: Scope, prototype = false) {
    this.parent = parent;
    this.prototype = prototype;
  }
  find(space: "names" | "tags", name: string): CSymbol | undefined {
    return this[space].get(name) ?? this.parent?.find(space, name);
  }
}

const number: Type = { is: "number" };
const library: Type = { is: "library" };
const pointer = (to?: Type, array = false): Type => ({
  is: "pointer",
  to,
  array,
});

const set = (words: string) => new Set(words.split(" "));
const baseTypes = set(
  "void char short int long float double signed unsigned _Bool bool _Complex _Imaginary __int128 _BitInt __signed__",
);
const qualifiers = set(
  "const volatile restrict __restrict __restrict__ __const __volatile__ _Atomic register auto inline __inline __inline__ _Noreturn _Thread_local thread_local __thread constexpr __extension__",
);
const storage = set("typedef extern static");
const typeWords = set(
  "struct union enum typeof __typeof__ typeof_unqual _Alignas alignas",
);
const attributes = set("__attribute__ __declspec asm __asm__ __asm");
const statements = set(
  "if else while do for switch case default return break continue goto",
);
const operators = set("sizeof _Alignof alignof __alignof__ _Generic");
const reserved = new Set([
  ...baseTypes,
  ...qualifiers,
  ...storage,
  ...typeWords,
  ...attributes,
  ...statements,
  ...operators,
  "_Static_assert",
  "static_assert",
]);
const builtinOffset = set("offsetof __builtin_offsetof");

const strength: Record<string, number> = {
  "||": 1,
  "&&": 2,
  "|": 3,
  "^": 4,
  "&": 5,
  "==": 6,
  "!=": 6,
  "<": 7,
  ">": 7,
  "<=": 7,
  ">=": 7,
  "<<": 8,
  ">>": 8,
  "+": 9,
  "-": 9,
  "*": 10,
  "/": 10,
  "%": 10,
};
const longMarks =
  /^(?:\.\.\.|<<=|>>=|->|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||[-+*/%&|^]=)/;

// The lexer returns single characters. Join the ones that form an operator.
function joinMarks(tokens: Token[]): Token[] {
  const out: Token[] = [];
  let ghosts: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    let token = tokens[i];
    if (token.kind === "ghost") {
      ghosts.push(...token.ghosts!);
      continue;
    }
    if (token.kind === "mark") {
      let text = token.text;
      for (let j = i + 1; j < i + 3 && text.length < 3; j++) {
        const next = tokens[j];
        if (next?.kind !== "mark" || next.part !== token.part) break;
        if (next.from !== token.from + text.length || token.from < 0) break;
        text += next.text;
      }
      const joined = longMarks.exec(text)?.[0];
      if (joined) {
        i += joined.length - 1;
        token = { ...token, text: joined };
      }
    }
    if (ghosts.length) {
      token = { ...token, ghosts };
      ghosts = [];
    }
    out.push(token);
  }
  out.push({ kind: "end", text: "", part: "", from: -1, ghosts });
  return out;
}

type Specifiers = {
  type?: Type;
  typedef: boolean;
  static: boolean;
  extern: boolean;
  tag?: CSymbol;
};
type Declarator = {
  name?: Token;
  wrap: (type?: Type) => Type | undefined;
  // Parameters of a function declarator, visible in the function's body.
  parameters?: Scope;
  // Names in an old style parameter list, declared after it.
  oldNames?: Token[];
};

export class CParser {
  readonly report: Report;
  readonly globals = new Scope();
  // One symbol per linked name, also when a block declares it extern.
  readonly linked: Names = new Map();
  readonly locals: boolean;
  // Something was skipped, so a missing declaration proves nothing.
  incomplete = false;
  private scope = this.globals;
  private labels: Names = new Map();
  private tokens: Token[] = [];
  private at = 0;

  // `locals` keeps functions private, because nothing links to a notebook.
  constructor(report: Report, locals: boolean) {
    this.report = report;
    this.locals = locals;
  }

  file(tokens: Token[]) {
    this.start(tokens);
    this.scope = this.globals;
    while (this.now.kind !== "end") this.recover(() => this.outer());
    this.ghosts(this.now);
  }
  // An include in a Code cell belongs before main, whatever came earlier.
  header(tokens: Token[]) {
    const { scope } = this;
    this.file(tokens);
    this.scope = scope;
  }
  // Each Code cell opens a block inside the previous one.
  cell(tokens: Token[]) {
    this.start(tokens);
    if (this.scope === this.globals) this.labels = new Map();
    this.scope = new Scope(this.scope);
    const own = this.scope;
    while (this.now.kind !== "end") {
      this.recover(() => this.statement());
      this.scope = own;
    }
    this.ghosts(this.now);
  }
  private start(tokens: Token[]) {
    this.tokens = joinMarks(tokens);
    this.at = 0;
  }

  private get now() {
    return this.tokens[this.at];
  }
  private peek(n = 1) {
    return this.tokens[Math.min(this.at + n, this.tokens.length - 1)];
  }
  private next() {
    const token = this.now;
    this.ghosts(token);
    if (token.kind !== "end") this.at++;
    return token;
  }
  private is(text: string) {
    return this.now.text === text && this.now.kind !== "string";
  }
  private take(text: string) {
    if (!this.is(text)) return false;
    this.next();
    return true;
  }
  private need(text: string) {
    if (!this.take(text)) throw new Unreadable();
  }
  private isName(token = this.now) {
    return token.kind === "name" && !reserved.has(token.text);
  }
  // Arguments a macro ignored. They are usually expressions.
  private ghosts(token: Token) {
    if (!token.ghosts?.length) return;
    const { ghosts } = token;
    token.ghosts = undefined;
    const { tokens, at, scope } = this;
    this.start(ghosts);
    try {
      while (this.now.kind !== "end") {
        if (this.startsType()) this.typeName();
        else this.expression();
        this.take(",");
      }
      return;
    } catch (error) {
      if (!(error instanceof Unreadable || error instanceof RangeError))
        throw error;
    } finally {
      this.tokens = tokens;
      this.at = at;
      this.scope = scope;
    }
    ghosts.forEach((t, i) => {
      if (t.kind !== "name" || reserved.has(t.text)) return;
      const before = ghosts[i - 1];
      const member =
        before?.text === "." ||
        (before?.text === ">" && ghosts[i - 2]?.text === "-");
      if (member) this.report.use(t, "field");
      else if (/^(struct|union|enum)$/.test(before?.text ?? "")) {
        const tag = this.scope.find("tags", t.text);
        this.report.use(t, tag ?? "library");
      } else this.lookup(t);
    });
  }

  // Skip what cannot be read, so that one mistake does not hide the rest.
  private recover(read: () => void) {
    const scope = this.scope;
    const start = this.at;
    try {
      read();
    } catch (error) {
      // Nesting can also exhaust the stack.
      if (!(error instanceof Unreadable || error instanceof RangeError))
        throw error;
      this.scope = scope;
      this.incomplete = true;
      let depth = 0;
      for (const t of this.tokens.slice(start, this.at))
        depth += t.text === "{" ? 1 : t.text === "}" ? -1 : 0;
      while (this.now.kind !== "end") {
        const { text } = this.now;
        if (text === "}" && depth <= 0) break;
        this.at++;
        if (text === "{") depth++;
        if (text === "}" && --depth <= 0) break;
        if (text === ";" && depth <= 0) break;
      }
    }
    if (this.at === start) this.at++;
  }

  private lookup(token: Token) {
    const symbol = this.scope.find("names", token.text);
    this.report.use(token, symbol ?? "library");
    return symbol;
  }

  private bind(
    token: Token,
    kind: SymbolKind,
    type: Type | undefined,
    { linked = false, defines = true, scope = this.scope } = {},
  ) {
    const space = kind === "tag" ? "tags" : "names";
    let symbol = scope[space].get(token.text);
    // Repeating a name in one scope is a second declaration of the same thing,
    // or the other branch of a condition.
    if (!symbol && linked) symbol = this.linked.get(token.text);
    if (!symbol) {
      symbol = {
        kind,
        name: token.text,
        external: linked && !this.locals,
        definitions: [],
      };
      if (token.optional) {
        // Without this declaration, later uses would mean the outer one.
        const outer = scope.parent?.find(space, token.text);
        if (outer) this.report.join(symbol, outer);
      }
    }
    symbol.type ??= type;
    if (defines) {
      symbol.definitions.push(token);
      if (type) symbol.type = type;
    }
    scope[space].set(token.text, symbol);
    if (linked) this.linked.set(token.text, symbol);
    this.report.use(token, symbol);
    return symbol;
  }

  // Declarations

  private outer() {
    if (this.take(";")) return;
    if (this.is("extern") && this.peek().kind === "string") {
      this.next();
      this.next();
      if (!this.take("{")) return;
      while (!this.is("}") && this.now.kind !== "end")
        this.recover(() => this.outer());
      this.take("}");
      return;
    }
    if (this.startsOldFunction()) {
      this.declaration(number);
      return;
    }
    if (this.startsDeclaration()) this.declaration();
    else this.expressionStatement();
  }

  // "main() {" without a return type.
  private startsOldFunction() {
    if (!this.isName() || this.peek().text !== "(") return false;
    return this.tokens[this.matching(this.at + 1) + 1]?.text === "{";
  }
  private matching(open: number) {
    let depth = 0;
    for (let i = open; i < this.tokens.length; i++) {
      if (this.tokens[i].kind === "string") continue;
      if (this.tokens[i].text === "(") depth++;
      if (this.tokens[i].text === ")" && !--depth) return i;
    }
    return this.tokens.length;
  }

  private startsType(token = this.now) {
    if (token.kind !== "name") return false;
    const { text } = token;
    if (baseTypes.has(text) || qualifiers.has(text) || typeWords.has(text))
      return true;
    return (
      !reserved.has(text) && this.scope.find("names", text)?.kind === "typedef"
    );
  }
  private startsDeclaration() {
    const { text, kind } = this.now;
    if (kind !== "name") return false;
    if (storage.has(text) || attributes.has(text)) return !/asm/.test(text);
    if (text === "_Static_assert" || text === "static_assert") return true;
    if (this.startsType()) return true;
    if (!this.isName() || this.scope.find("names", text)) return false;
    // A type from a library, recognized by what follows it.
    let i = 1;
    const { text: following } = this.peek(i);
    if (following === "(")
      return (
        this.peek(2).text === "*" &&
        this.isName(this.peek(3)) &&
        this.peek(4).text === ")" &&
        /^[([]$/.test(this.peek(5).text)
      );
    while (
      this.peek(i).text === "*" ||
      (this.peek(i).kind === "name" && qualifiers.has(this.peek(i).text))
    )
      i++;
    return (
      this.isName(this.peek(i)) && /^([;,=([:]|)$/.test(this.peek(i + 1).text)
    );
  }

  private skipGroup() {
    const end = this.matching(this.at);
    this.next();
    while (this.at < end) {
      const token = this.next();
      if (token.kind === "end") throw new Unreadable();
      // Such as cleanup(function). Attribute words themselves mean nothing.
      const symbol = this.isName(token) && this.scope.find("names", token.text);
      if (symbol) this.report.use(token, symbol);
    }
    this.need(")");
  }
  private attributes() {
    for (;;) {
      if (this.now.kind === "name" && attributes.has(this.now.text)) {
        this.next();
        while (qualifiers.has(this.now.text)) this.next();
        if (this.is("(")) this.skipGroup();
      } else if (this.is("[") && this.peek().text === "[") {
        let depth = 0;
        do {
          const { text, kind } = this.next();
          if (kind === "end") throw new Unreadable();
          depth += text === "[" ? 1 : text === "]" ? -1 : 0;
        } while (depth);
      } else return;
    }
  }

  // `unknown` accepts an undeclared name as a library type.
  private specifiers(unknown = true): Specifiers {
    const result: Specifiers = { typedef: false, static: false, extern: false };
    let typed = false;
    for (;;) {
      this.attributes();
      const { text, kind } = this.now;
      if (kind !== "name") break;
      if (storage.has(text)) {
        this.next();
        result[text as "typedef" | "extern" | "static"] = true;
      } else if (text === "_Atomic" && this.peek().text === "(") {
        this.next();
        this.next();
        result.type = this.typeName();
        this.need(")");
        typed = true;
      } else if (qualifiers.has(text)) this.next();
      else if (baseTypes.has(text)) {
        this.next();
        if (text === "_BitInt" && this.take("(")) {
          this.expression();
          this.need(")");
        }
        result.type ??= number;
        typed = true;
      } else if (text === "_Alignas" || text === "alignas") {
        this.next();
        this.need("(");
        if (this.startsType()) this.typeName();
        else this.expression();
        this.need(")");
      } else if (/typeof/.test(text)) {
        this.next();
        this.need("(");
        result.type = this.startsType() ? this.typeName() : this.expression();
        this.need(")");
        typed = true;
      } else if (text === "struct" || text === "union") {
        Object.assign(result, this.record());
        typed = true;
      } else if (text === "enum") {
        Object.assign(result, this.enumeration());
        typed = true;
      } else if (!typed && this.isName()) {
        const symbol = this.scope.find("names", text);
        if (symbol ? symbol.kind !== "typedef" : !unknown) break;
        this.report.use(this.next(), symbol ?? "library");
        result.type = symbol ? symbol.type : library;
        typed = true;
      } else break;
    }
    return result;
  }

  private tag(token: Token, defines: boolean): CSymbol {
    // A structure first named in a parameter list belongs outside of it.
    let scope = this.scope;
    while (scope.prototype && scope.parent) scope = scope.parent;
    const alone = defines || this.is(";");
    const known = alone
      ? scope.tags.get(token.text)
      : scope.find("tags", token.text);
    if (known) {
      if (defines) known.definitions.push(token);
      this.report.use(token, known);
      return known;
    }
    return this.bind(token, "tag", undefined, { defines, scope });
  }

  private record() {
    const union = this.next().text === "union";
    this.attributes();
    const name = this.isName() ? this.next() : undefined;
    this.attributes();
    const defines = this.is("{");
    if (!name && !defines) throw new Unreadable();
    const tag = name && this.tag(name, defines);
    const record: RecordType =
      tag?.type?.is === "record"
        ? tag.type.record
        : { fields: new Map(), members: [], union };
    // Keep one object per structure, so that a typedef can recognize it.
    const type: Type =
      tag?.type?.is === "record" ? tag.type : { is: "record", record };
    if (tag) tag.type = type;
    if (this.take("{")) {
      while (!this.take("}")) {
        if (this.now.kind === "end") throw new Unreadable();
        this.member(record);
      }
      this.attributes();
    }
    return { type, tag };
  }

  private member(record: RecordType) {
    if (this.take(";")) return;
    if (/^(_S|s)tatic_assert$/.test(this.now.text)) {
      this.next();
      this.call();
      this.need(";");
      return;
    }
    const { type } = this.specifiers();
    if (this.is(";")) {
      if (type?.is === "record") {
        record.members.push(type.record);
        // The members of an unnamed one are used as if they were our own.
        for (const [name, field] of type.record.fields)
          record.fields.set(name, field);
      }
      this.next();
      return;
    }
    do {
      const { name, wrap } = this.declarator();
      if (name) {
        const old = record.fields.get(name.text);
        const field: CSymbol = old ?? {
          kind: "field",
          name: name.text,
          external: false,
          definitions: [],
        };
        field.type ??= wrap(type);
        field.definitions.push(name);
        if (!old) record.members.push(field);
        record.fields.set(name.text, field);
        this.report.use(name, field);
      }
      if (this.take(":")) this.conditional();
      this.attributes();
    } while (this.take(","));
    this.need(";");
  }

  private enumeration() {
    this.next();
    this.attributes();
    const name = this.isName() ? this.next() : undefined;
    if (this.take(":")) this.specifiers();
    const defines = this.is("{");
    if (!name && !defines) throw new Unreadable();
    const tag = name && this.tag(name, defines);
    if (tag) tag.type = number;
    if (this.take("{"))
      while (!this.take("}")) {
        if (!this.isName()) throw new Unreadable();
        this.bind(this.next(), "constant", number);
        this.attributes();
        if (this.take("=")) this.conditional();
        if (!this.is("}")) this.need(",");
      }
    return { type: number, tag };
  }

  private declarator(): Declarator {
    let pointers = 0;
    for (;;) {
      this.attributes();
      if (this.take("*") || this.take("^")) pointers++;
      else if (qualifiers.has(this.now.text)) this.next();
      else break;
    }
    let inner: Declarator | undefined;
    let name: Token | undefined;
    if (this.isName()) name = this.next();
    else if (this.is("(")) {
      const next = this.peek();
      if (
        /^[*(^[]$/.test(next.text) ||
        attributes.has(next.text) ||
        (this.isName(next) && !this.startsType(next))
      ) {
        this.next();
        inner = this.declarator();
        this.need(")");
      }
    }
    const suffixes: ((type?: Type) => Type)[] = [];
    let parameters: Scope | undefined;
    let oldNames: Token[] | undefined;
    for (;;) {
      this.attributes();
      if (this.is("(")) {
        const list = this.parameters();
        parameters ??= list.scope;
        oldNames ??= list.oldNames;
        suffixes.push((returns) => ({ is: "function", returns }));
      } else if (this.take("[")) {
        while (this.is("static") || qualifiers.has(this.now.text)) this.next();
        if (this.is("*") && this.peek().text === "]") this.next();
        else if (!this.is("]")) this.expression();
        this.need("]");
        suffixes.push((to) => pointer(to, true));
      } else break;
    }
    const wrap = (type?: Type) => {
      for (let i = 0; i < pointers; i++) type = pointer(type);
      for (const suffix of suffixes.toReversed()) type = suffix(type);
      return inner ? inner.wrap(type) : type;
    };
    return {
      name: name ?? inner?.name,
      wrap,
      parameters: inner?.parameters ?? parameters,
      oldNames: inner?.oldNames ?? oldNames,
    };
  }

  private parameters() {
    this.need("(");
    const outside = this.scope;
    const scope = (this.scope = new Scope(outside, true));
    // f(a, b) int a; int b; { ... }
    const end = this.matching(this.at - 1);
    const inside = this.tokens.slice(this.at, end);
    const after = this.tokens[end + 1];
    if (
      inside.length &&
      after?.kind === "name" &&
      !attributes.has(after.text) &&
      inside.every((t, i) =>
        i % 2 ? t.text === "," : this.isName(t) && !this.startsType(t),
      )
    ) {
      while (this.at <= end) this.next();
      this.scope = outside;
      return { scope, oldNames: inside.filter((t) => t.kind === "name") };
    }
    while (!this.take(")")) {
      if (this.now.kind === "end") throw new Unreadable();
      if (!this.take("...")) {
        const start = this.at;
        const { type } = this.specifiers();
        const { name, wrap } = this.declarator();
        if (name) this.bind(name, "parameter", wrap(type));
        if (this.at === start) throw new Unreadable();
      }
      if (!this.is(")")) this.need(",");
    }
    this.scope = outside;
    return { scope };
  }

  private typeName() {
    const { type } = this.specifiers();
    const { name, wrap } = this.declarator();
    if (name) throw new Unreadable();
    return wrap(type);
  }

  private declaration(implied?: Type) {
    if (/^(_S|s)tatic_assert$/.test(this.now.text)) {
      this.next();
      this.call();
      this.need(";");
      return;
    }
    const specifiers: Specifiers = implied
      ? { type: implied, typedef: false, static: false, extern: false }
      : this.specifiers();
    const outer = this.scope === this.globals;
    if (this.take(";")) return;
    let first = true;
    do {
      const { name, wrap, parameters, oldNames } = this.declarator();
      if (!name) throw new Unreadable();
      const type = wrap(specifiers.type);
      const isFunction = type?.is === "function";
      if (specifiers.typedef) {
        const symbol = this.bind(name, "typedef", type);
        const { tag } = specifiers;
        // typedef struct item { ... } item; reads as one name.
        if (tag?.name === name.text && type === tag.type)
          this.report.join(symbol, tag);
        continue;
      }
      if (
        first &&
        outer &&
        isFunction &&
        (this.is("{") || (oldNames && !this.is(";")))
      ) {
        this.bind(name, "function", type, { linked: !specifiers.static });
        this.body(parameters!, oldNames);
        return;
      }
      first = false;
      this.attributes();
      const initialized = this.is("=");
      this.bind(name, isFunction ? "function" : "variable", type, {
        linked:
          !specifiers.static && (outer || specifiers.extern || isFunction),
        defines: initialized || !(isFunction || specifiers.extern),
      });
      if (this.take("=")) this.initializer(type);
    } while (this.take(","));
    this.need(";");
  }

  private body(parameters: Scope, oldNames: Token[] = []) {
    const { scope, labels } = this;
    // Parameters and the outermost block share one scope.
    this.scope = new Scope(scope);
    for (const [name, symbol] of parameters.names)
      this.scope.names.set(name, symbol);
    this.labels = new Map();
    while (oldNames.length && !this.is("{")) {
      if (this.now.kind === "end") throw new Unreadable();
      this.declaration();
    }
    for (const token of oldNames) this.lookup(token);
    this.need("{");
    this.block();
    this.scope = scope;
    this.labels = labels;
  }
  // The rest of a block whose brace was already read.
  private block() {
    const { scope } = this;
    while (!this.is("}") && this.now.kind !== "end") {
      this.recover(() => this.statement());
      this.scope = scope;
    }
    this.need("}");
  }

  private initializer(type?: Type): Type | undefined {
    if (!this.is("{")) return this.assignment();
    this.next();
    const record = type?.is === "record" ? type.record : undefined;
    const element =
      type?.is === "pointer"
        ? type.to
        : type?.is === "library"
          ? library
          : undefined;
    // Undefined once values without braces make the position unclear.
    let position: number | undefined = 0;
    // Values still filling a nested structure that was written without braces.
    let filling = 0;
    while (!this.take("}")) {
      if (this.now.kind === "end") throw new Unreadable();
      let target: Type | undefined;
      const named =
        this.is(".") ||
        this.is("[") ||
        (this.isName() && this.peek().text === ":");
      if (named) {
        target = type;
        let top = true;
        while (!this.take("=") && !this.take(":")) {
          if (this.take("[")) {
            this.conditional();
            if (this.take("...")) this.conditional();
            this.need("]");
            target = target?.is === "pointer" ? target.to : undefined;
          } else {
            this.take(".");
            if (!this.isName()) throw new Unreadable();
            const token = this.next();
            const at: number =
              record?.members.findIndex((m) =>
                "kind" in m ? m.name === token.text : m.fields.has(token.text),
              ) ?? -1;
            if (top) position = at < 0 ? undefined : at + 1;
            target = this.field(token, target);
          }
          top = false;
        }
      } else if (filling) {
        filling--;
      } else if (record) {
        const member: CSymbol | RecordType | undefined =
          position === undefined ? undefined : record.members[position++];
        target =
          member && "kind" in member
            ? member.type
            : member && { is: "record", record: member };
      } else target = element;
      const braces = this.is("{");
      const text = this.now.kind === "string";
      const value = this.initializer(target);
      const nested =
        target?.is === "record" || (target?.is === "pointer" && target.array);
      if (named || braces) filling = 0;
      else if (nested && !text && value?.is !== target?.is) {
        const count = values(target);
        if (count) filling = count - 1;
        else position = undefined;
      }
      if (!this.is("}")) this.need(",");
    }
    return type;
  }

  // Statements

  private statement() {
    const { text, kind } = this.now;
    if (this.take(";")) return;
    if (this.take("{")) {
      const { scope } = this;
      this.scope = new Scope(scope);
      this.block();
      this.scope = scope;
      return;
    }
    if (kind === "name" && this.isName() && this.peek().text === ":") {
      this.label(this.next(), true);
      this.next();
      this.attributes();
      if (!this.is("}") && this.now.kind !== "end") this.statement();
      return;
    }
    if (kind === "name" && statements.has(text)) return this.control(text);
    if (/^(__)?asm(__)?$/.test(text)) {
      this.attributes();
      this.need(";");
      return;
    }
    if (this.startsDeclaration()) this.declaration();
    else this.expressionStatement();
  }

  private control(keyword: string) {
    this.next();
    const { scope } = this;
    const condition = () => {
      this.need("(");
      this.expression();
      this.need(")");
    };
    const nested = () => {
      this.statement();
      this.scope = scope;
    };
    switch (keyword) {
      case "if":
        condition();
        nested();
        if (this.take("else")) nested();
        return;
      case "while":
      case "switch":
        condition();
        nested();
        return;
      case "do":
        nested();
        this.need("while");
        condition();
        this.need(";");
        return;
      case "for":
        this.need("(");
        this.scope = new Scope(scope);
        if (this.startsDeclaration()) this.declaration();
        else if (!this.take(";")) {
          this.expression();
          this.need(";");
        }
        if (!this.is(";")) this.expression();
        this.need(";");
        if (!this.is(")")) this.expression();
        this.need(")");
        this.statement();
        this.scope = scope;
        return;
      case "case":
        this.conditional();
        if (this.take("...")) this.conditional();
        this.need(":");
        if (!this.is("}")) this.statement();
        return;
      case "default":
        this.need(":");
        if (!this.is("}")) this.statement();
        return;
      case "goto":
        if (this.take("*")) this.expression();
        else if (this.isName()) this.label(this.next(), false);
        this.need(";");
        return;
      case "return":
        if (!this.is(";")) this.expression();
        this.need(";");
        return;
      case "break":
      case "continue":
        this.need(";");
        return;
      default:
        throw new Unreadable();
    }
  }
  private label(token: Token, defines: boolean) {
    let symbol = this.labels.get(token.text);
    if (!symbol) {
      symbol = {
        kind: "label",
        name: token.text,
        external: false,
        definitions: [],
      };
      this.labels.set(token.text, symbol);
    }
    if (defines) symbol.definitions.push(token);
    this.report.use(token, symbol);
  }
  private expressionStatement() {
    this.expression();
    // A library macro can stand for a whole statement: NAME(...) x = 1;
    if (this.tokens[this.at - 1].text === ")" && !this.is(";")) return;
    this.need(";");
  }

  // Expressions return their type, or undefined when it is unknown.

  private expression(): Type | undefined {
    let type = this.assignment();
    while (this.take(",")) type = this.assignment();
    return type;
  }
  private assignment(): Type | undefined {
    const type = this.conditional();
    if (
      this.now.kind !== "mark" ||
      !/^([-+*/%&|^]|<<|>>)?=$/.test(this.now.text)
    )
      return type;
    this.next();
    this.assignment();
    return type;
  }
  private conditional(): Type | undefined {
    const condition = this.binary(1);
    if (!this.take("?")) return condition;
    const yes = this.is(":") ? condition : this.expression();
    this.need(":");
    const no = this.conditional();
    return yes && yes.is !== "number" ? yes : (no ?? yes);
  }
  private binary(level: number): Type | undefined {
    let left = this.cast();
    for (;;) {
      const operator = this.now.kind === "mark" ? this.now.text : "";
      const own = strength[operator];
      if (!own || own < level) return left;
      this.next();
      const right = this.binary(own + 1);
      if (own !== strength["+"]) left = number;
      else if (left?.is === "number") left = right;
      else if (left?.is === "pointer" && right?.is === "pointer") left = number;
    }
  }

  // "(name)" is a cast only if the name is a type. For a name from a library,
  // look at what follows.
  private startsTypeInParentheses() {
    const token = this.peek();
    if (this.startsType(token)) return true;
    if (!this.isName(token) || this.scope.find("names", token.text))
      return false;
    let i = 2;
    while (this.peek(i).text === "*") i++;
    if (this.peek(i).text !== ")") return false;
    const after = this.peek(i + 1);
    return (
      i > 2 ||
      after.text === "{" ||
      after.kind === "number" ||
      after.kind === "string" ||
      after.kind === "name"
    );
  }
  private cast(): Type | undefined {
    if (!this.is("(") || !this.startsTypeInParentheses()) return this.unary();
    this.next();
    const type = this.typeName();
    this.need(")");
    if (this.is("{")) return this.postfix(this.initializer(type));
    this.cast();
    return type;
  }

  private unary(): Type | undefined {
    const { text, kind } = this.now;
    if (kind === "mark") {
      if (text === "++" || text === "--") {
        this.next();
        return this.unary();
      }
      if (text === "*") {
        this.next();
        return target(this.cast());
      }
      if (text === "&") {
        this.next();
        const type = this.cast();
        return type && pointer(type);
      }
      if (text === "&&") {
        this.next();
        if (!this.isName()) throw new Unreadable();
        this.label(this.next(), false);
        return pointer();
      }
      if (/^[-+~!]$/.test(text)) {
        this.next();
        this.cast();
        return number;
      }
    }
    if (kind === "name" && text === "__extension__") {
      this.next();
      return this.cast();
    }
    if (kind === "name" && /^(sizeof|_*alignof(__)?|_Alignof)$/.test(text)) {
      this.next();
      if (this.is("(") && this.startsTypeInParentheses()) {
        this.next();
        const type = this.typeName();
        this.need(")");
        if (this.is("{")) this.postfix(this.initializer(type));
      } else this.unary();
      return number;
    }
    return this.postfix(this.primary());
  }

  private primary(): Type | undefined {
    const token = this.now;
    if (token.kind === "number") {
      this.next();
      return number;
    }
    if (token.kind === "string") {
      this.next();
      // Neighboring strings join, also through names such as PRId64.
      while (
        this.now.kind === "string" ||
        (this.isName() && !this.scope.find("names", this.now.text))
      ) {
        if (this.now.kind === "name") this.lookup(this.now);
        this.next();
      }
      return token.text[0] === "'" ? number : pointer(number);
    }
    if (this.take("(")) {
      if (this.take("{")) {
        const { scope } = this;
        this.scope = new Scope(scope);
        this.block();
        this.scope = scope;
        this.need(")");
        return;
      }
      const type = this.expression();
      this.need(")");
      return type;
    }
    if (token.text === "_Generic") return this.generic();
    if (!this.isName()) throw new Unreadable();
    this.next();
    if (builtinOffset.has(token.text) && this.is("(")) {
      this.lookup(token);
      this.next();
      let type = this.typeName();
      this.need(",");
      do {
        if (!this.isName()) throw new Unreadable();
        type = this.field(this.next(), type);
        while (this.take("[")) {
          this.expression();
          this.need("]");
          type = target(type);
        }
      } while (this.take("."));
      this.need(")");
      return number;
    }
    return this.lookup(token)?.type;
  }
  private generic() {
    this.next();
    this.need("(");
    this.assignment();
    let result: Type | undefined;
    while (this.take(",")) {
      if (!this.take("default")) this.typeName();
      this.need(":");
      result ??= this.assignment();
    }
    this.need(")");
    return result;
  }

  private postfix(type?: Type): Type | undefined {
    for (;;) {
      if (this.is("(")) {
        this.call();
        if (type?.is === "pointer") type = type.to;
        type = type?.is === "function" ? type.returns : undefined;
      } else if (this.take("[")) {
        const index = this.expression();
        this.need("]");
        type = target(type?.is === "number" ? index : type);
      } else if (this.is(".") || this.is("->")) {
        this.next();
        if (!this.isName()) throw new Unreadable();
        type = this.field(this.next(), type?.is === "pointer" ? type.to : type);
      } else if (!this.take("++") && !this.take("--")) return type;
    }
  }
  private call() {
    this.need("(");
    while (!this.take(")")) {
      if (this.now.kind === "end") throw new Unreadable();
      // Macros such as va_arg take a type. An empty argument is legal too.
      if (this.startsType()) this.typeName();
      else if (!this.is(",") && !this.is(")")) this.assignment();
      if (!this.is(")")) this.need(",");
    }
  }

  private field(token: Token, type?: Type): Type | undefined {
    if (type?.is === "library") {
      this.report.use(token, "library");
      return library;
    }
    const field =
      type?.is === "record" ? type.record.fields.get(token.text) : undefined;
    this.report.use(token, field ?? "field");
    return field?.type;
  }
}

// How many plain values fill the type, or undefined if it holds an array.
function values(type?: Type, depth = 0): number | undefined {
  // Broken code can nest a structure in itself.
  if (depth > 32) return;
  if (type?.is === "pointer" && type.array) return;
  if (type?.is === "library" || !type) return;
  if (type.is !== "record") return 1;
  let count = 0;
  for (const member of type.record.members) {
    const own = values(
      "kind" in member ? member.type : { is: "record", record: member },
      depth + 1,
    );
    if (!own) return;
    if (type.record.union) return own;
    count += own;
  }
  return count;
}

function target(type?: Type): Type | undefined {
  if (type?.is === "pointer") return type.to;
  if (type?.is === "function" || type?.is === "library") return type;
}
