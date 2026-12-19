import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode } from "@lezer/common";
import type { Doc } from "../model.ts";
import { editedCells } from "../notebook.ts";
import { declaratorId } from "./signatures.ts";

type Occurrence = { id: string; from: number; to: number };
export type Binding = {
  name: string;
  definition: Occurrence;
  occurrences: Occurrence[];
  global: boolean;
  internal: boolean;
  prototype: boolean;
};
type Scope = Map<string, Binding>;
const keywords = new Set(
  "auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Alignas _Alignof _Atomic _Bool _Complex _Generic _Imaginary _Noreturn _Static_assert _Thread_local alignas alignof bool constexpr false nullptr static_assert thread_local true typeof typeof_unqual asm main NULL stdin stdout stderr".split(
    " ",
  ),
);

// Resolve ordinary C names in source order. The notebook emitter places
// Declarations at file scope, then opens a nested block for each Code cell.
export function indexSymbols(doc: Doc) {
  const globals: Scope = new Map();
  const bindings: Binding[] = [];
  const names = new Set<string>();
  const directives: string[] = [];
  const invalid = new Set<string>();
  let incomplete = false;
  const units = doc.cells
    ? [
        ...doc.cells.filter((c) => c.kind === "declarations"),
        ...doc.cells.filter((c) => c.kind === "code"),
      ]
    : [doc];
  if (units.reduce((n, c) => n + c.source.length, 0) > 512 * 1024)
    throw Error("Symbol tools support up to 512 KiB of C per document.");
  let outer: Scope = globals;
  for (const unit of units) {
    if ("kind" in unit && unit.kind === "code") outer = new Map(outer);
    const { source, id } = unit;
    const value = (n: SyntaxNode) => source.slice(n.from, n.to);
    const at = (n: SyntaxNode): Occurrence => ({ id, from: n.from, to: n.to });
    const tree = cppLanguage.parser.parse(source);
    tree.iterate({
      enter(n) {
        if (n.type.isError) incomplete = true;
        if (n.name === "PreprocDirective") directives.push(value(n.node));
        if (n.name.endsWith("Identifier")) names.add(value(n.node));
      },
    });
    const declarations = new Set<number>();
    function define(
      n: SyntaxNode,
      scope: Scope,
      owner: SyntaxNode,
      prototype = false,
    ) {
      const name = value(n),
        loc = at(n);
      declarations.add(n.from);
      const old = scope.get(name);
      if (scope === globals && old) {
        if (!prototype && !old.prototype) invalid.add(name);
        if (!prototype) {
          old.definition = loc;
          old.prototype = false;
        }
        old.occurrences.push(loc);
        return;
      }
      const binding: Binding = {
        name,
        definition: loc,
        occurrences: [loc],
        global: scope === globals,
        internal: !!owner.getChild("static"),
        prototype,
      };
      scope.set(name, binding);
      bindings.push(binding);
    }
    function visit(n: SyntaxNode, scope: Scope) {
      if (n.name === "PreprocDirective" || n.name === "FieldIdentifier") return;
      if (n.name === "Identifier") {
        if (!declarations.has(n.from))
          scope.get(value(n))?.occurrences.push(at(n));
        return;
      }
      if (n.name === "FunctionDefinition") {
        const body = n.getChild("CompoundStatement");
        const local = new Map(scope);
        let decl = n.firstChild;
        while (decl && !decl.name.endsWith("Declarator"))
          decl = decl.nextSibling;
        while (decl?.name === "PointerDeclarator") decl = decl.firstChild;
        const name = decl?.getChild("Identifier");
        if (name) {
          define(name, scope, n);
          local.set(value(name), scope.get(value(name))!);
        }
        for (const param of decl
          ?.getChild("ParameterList")
          ?.getChildren("ParameterDeclaration") ?? [])
          visit(param, local);
        if (body) visit(body, local);
        return;
      }
      if (n.name === "ParameterList") return; // Names in prototypes have no body.
      if (n.name === "CompoundStatement" || n.name === "ForStatement")
        scope = new Map(scope);
      for (let child = n.firstChild; child; child = child.nextSibling) {
        if (n.name === "Declaration" || n.name === "ParameterDeclaration") {
          const name = declaratorId(child);
          if (name)
            define(
              name,
              scope,
              n,
              child.name === "FunctionDeclarator" || !!n.getChild("extern"),
            );
        }
        visit(child, scope);
      }
    }
    visit(tree.topNode, outer);
  }
  return {
    globals,
    bindings,
    names,
    incomplete,
    directives,
    invalid,
    at(id: string, offset: number) {
      return bindings.find((b) =>
        b.occurrences.some(
          (o) => o.id === id && o.from <= offset && offset <= o.to,
        ),
      );
    },
  };
}

export function prepareRename(
  doc: Doc,
  id: string,
  offset: number,
  files: Doc[] = [],
) {
  const index = indexSymbols(doc);
  const target = index.at(id, offset);
  if (!target)
    throw Error(
      "Place the caret on a declared C variable, parameter or function.",
    );
  if (index.incomplete)
    throw Error("Resolve syntax errors or unsupported syntax before renaming.");
  const name = target.name;
  if (
    !/^[a-zA-Z_]\w*$/.test(name) ||
    keywords.has(name) ||
    index.invalid.has(name) ||
    target.prototype
  )
    throw Error("Select an unambiguous definition in this document.");
  if (
    index.directives.some(
      (s) =>
        new RegExp("\\b" + name + "\\b").test(s) ||
        /^#\s*(if|else|elif|endif)/.test(s),
    )
  )
    throw Error("Cannot safely rename across these preprocessor directives.");
  if (
    target.global &&
    !target.internal &&
    !doc.cells &&
    files.some(
      (f) =>
        f.id !== doc.id &&
        /\.[ch]$/.test(f.name) &&
        new RegExp("\\b" + name + "\\b").test(f.source),
    )
  )
    throw Error(
      "This name also occurs in another C file or header. Cross-file rename is unavailable.",
    );
  const occurrences = target.occurrences;
  const external = target.global && !target.internal && !doc.cells;
  function apply(next: string) {
    if (
      next.length > 128 ||
      (next.length - name.length) * occurrences.length > 3 * 1024 * 1024
    )
      throw Error("The new name or resulting change is too long.");
    if (
      !/^[a-zA-Z_]\w*$/.test(next) ||
      keywords.has(next) ||
      /^_[_A-Z]/.test(next)
    )
      throw Error("Enter a valid, non-reserved C identifier.");
    if (
      index.names.has(next) ||
      (external &&
        files.some(
          (f) =>
            f.id !== doc.id &&
            /\.[ch]$/.test(f.name) &&
            new RegExp("\\b" + next + "\\b").test(f.source),
        )) ||
      index.directives.some((s) => new RegExp("\\b" + next + "\\b").test(s))
    )
      throw Error(
        "This name already occurs in the source. Choose a distinct identifier.",
      );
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
    return doc.cells
      ? { ...doc, cells: editedCells(doc, doc.cells.map(rewrite)) }
      : rewrite(doc);
  }
  return { doc, target, apply };
}
