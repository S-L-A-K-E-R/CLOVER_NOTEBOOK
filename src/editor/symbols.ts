import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode } from "@lezer/common";
import type { Doc } from "../model.ts";
import { editedCells } from "../notebook.ts";
import { declaredName } from "./signatures.ts";

type Occurrence = { id: string; from: number; to: number };
export type Binding = {
  ordinal: number;
  name: string;
  definition: Occurrence;
  occurrences: Occurrence[];
  global: boolean;
  internal: boolean;
  prototype: boolean;
};
// Keep declarations local to their block so that a duplicate can be
// distinguished from a legal shadow of an enclosing declaration.
class Scope extends Map<string, Binding> {
  readonly parent?: Scope;
  constructor(parent?: Scope) {
    super();
    this.parent = parent;
  }
  resolve(name: string): Binding | undefined {
    return this.get(name) ?? this.parent?.resolve(name);
  }
}
const keywords = new Set(
  "auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Alignas _Alignof _Atomic _Bool _Complex _Generic _Imaginary _Noreturn _Static_assert _Thread_local alignas alignof bool constexpr false nullptr static_assert thread_local true typeof typeof_unqual asm main NULL stdin stdout stderr".split(
    " ",
  ),
);

// Resolve ordinary C names in source order. The notebook emitter places
// Declarations at file scope, then opens a nested block for each Code cell.
export function indexSymbols(doc: Doc) {
  const globals = new Scope();
  const bindings: Binding[] = [];
  // Declaration order stays stable when an identifier changes length.
  // Include unresolved uses so we can detect accidentally capturing one.
  const resolutions: number[] = [];
  const ambiguous = new Set<Binding>();
  const unsupported = new Set<string>();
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
    if ("kind" in unit && unit.kind === "code") outer = new Scope(outer);
    const { source, id } = unit;
    const value = (n: SyntaxNode) => source.slice(n.from, n.to);
    const at = (n: SyntaxNode): Occurrence => ({ id, from: n.from, to: n.to });
    const tree = cppLanguage.parser.parse(source);
    tree.iterate({
      enter(n) {
        if (n.type.isError) incomplete = true;
        if (n.name === "PreprocDirective") directives.push(value(n.node));
        // Typedefs and enumerators share the ordinary identifier namespace.
        if (n.name === "Enumerator" || n.name === "TypeDefinition") {
          const key = declaredName(
            n.node,
            n.name === "Enumerator" ? "Identifier" : "TypeIdentifier",
          );
          if (key) unsupported.add(value(key));
        }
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
        ordinal: bindings.length,
        name,
        definition: loc,
        occurrences: [loc],
        global: scope === globals,
        internal: !!owner.getChild("static"),
        prototype,
      };
      if (old) {
        ambiguous.add(old);
        ambiguous.add(binding);
      }
      scope.set(name, binding);
      bindings.push(binding);
    }
    function visit(n: SyntaxNode, scope: Scope) {
      if (n.name === "PreprocDirective" || n.name === "FieldIdentifier") return;
      // The C++ parser reads sizeof(data) as a type even for a visible
      // variable. Tags (struct data) and fields have separate namespaces.
      const sizeOperand =
        n.name === "TypeIdentifier" &&
        n.parent?.name === "TypeDescriptor" &&
        n.parent.parent?.name === "SizeofExpression";
      if (n.name === "Identifier" || sizeOperand) {
        if (!declarations.has(n.from)) {
          const binding = scope.resolve(value(n));
          resolutions.push(binding?.ordinal ?? -1);
          binding?.occurrences.push(at(n));
        }
        return;
      }
      if (
        n.name === "TypeIdentifier" &&
        !["StructSpecifier", "UnionSpecifier", "EnumSpecifier"].includes(
          n.parent?.name ?? "",
        )
      ) {
        unsupported.add(value(n));
      }
      if (n.name === "FunctionDefinition") {
        const body = n.getChild("CompoundStatement");
        const local = new Scope(scope);
        let decl = n.firstChild;
        while (decl && !decl.name.endsWith("Declarator"))
          decl = decl.nextSibling;
        while (decl?.name === "PointerDeclarator")
          decl =
            decl.getChild("FunctionDeclarator") ??
            decl.getChild("PointerDeclarator");
        const name = decl?.getChild("Identifier");
        if (name) define(name, scope, n);
        for (const param of decl
          ?.getChild("ParameterList")
          ?.getChildren("ParameterDeclaration") ?? [])
          visit(param, local);
        // Parameters and declarations in the outer function body share a scope.
        for (let child = body?.firstChild; child; child = child.nextSibling)
          visit(child, local);
        return;
      }
      if (n.name === "ParameterList") return; // Names in prototypes have no body.
      if (n.name === "CompoundStatement" || n.name === "ForStatement")
        scope = new Scope(scope);
      for (let child = n.firstChild; child; child = child.nextSibling) {
        if (
          (n.name === "Declaration" || n.name === "ParameterDeclaration") &&
          (child.name === "Identifier" || child.name.endsWith("Declarator"))
        ) {
          const declarator =
            child.name === "InitDeclarator" ? child.firstChild : child;
          const name = declarator && declaredName(declarator);
          if (name && declarator) {
            // Array bounds can refer to an outer name up to the end of
            // this declarator. The initializer sees the new declaration.
            declarations.add(name.from);
            visit(declarator, scope);
            const prototype =
              n.name === "Declaration" &&
              (name.parent?.name === "FunctionDeclarator" ||
                !!n.getChild("extern"));
            if (prototype && scope !== globals) unsupported.add(value(name));
            define(name, scope, n, prototype);
            if (child.name === "InitDeclarator")
              for (
                let init = declarator.nextSibling;
                init;
                init = init.nextSibling
              )
                visit(init, scope);
            continue;
          }
        }
        visit(child, scope);
      }
    }
    visit(tree.topNode, outer);
  }
  return {
    globals,
    bindings,
    resolutions,
    unsupported,
    ambiguous,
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
    (target.global && index.invalid.has(name)) ||
    index.ambiguous.has(target) ||
    index.unsupported.has(name) ||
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
  const { occurrences, ordinal } = target;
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
      next === name ||
      index.unsupported.has(next) ||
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
        "This name conflicts with another declaration, type or directive.",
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
    const rewritten = doc.cells
      ? { ...doc, cells: editedCells(doc, doc.cells.map(rewrite)) }
      : rewrite(doc);
    // Compare every use, in both directions. An inner declaration might
    // intercept a renamed use, or the new name might capture an existing use.
    const after = indexSymbols(rewritten);
    const renamed = after.bindings[ordinal];
    if (
      after.incomplete ||
      after.bindings.length !== index.bindings.length ||
      renamed?.name !== next ||
      after.ambiguous.has(renamed) ||
      after.resolutions.length !== index.resolutions.length ||
      after.resolutions.some((binding, i) => binding !== index.resolutions[i])
    )
      throw Error(
        "That name would cause a duplicate declaration or change which symbol a reference uses.",
      );
    return rewritten;
  }
  return { doc, target, apply };
}
