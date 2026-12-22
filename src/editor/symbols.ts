import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode } from "@lezer/common";
import type { Doc } from "../model.ts";
import { editedCells } from "../notebook.ts";
import {
  docWords,
  findMacro,
  macroAt,
  usesOf,
  words,
  type DocWord,
  type Occurrence,
} from "./preprocessor.ts";
import { declaredName } from "./signatures.ts";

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
  // Names in the cells or file that contain syntax we could not read.
  const unread = new Set<string>();
  const invalid = new Set<string>();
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
    // The parser reports an error for a directive that ends without a newline,
    // which is how most notebook cells end.
    const tree = cppLanguage.parser.parse(source + "\n");
    let readable = true;
    tree.iterate({
      enter(n) {
        if (n.type.isError) readable = false;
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
    if (!readable) for (const word of words(source)) unread.add(word.name);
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
    unread,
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

// What the rename and reference dialogs show for a variable or a macro.
export type Target = Pick<Binding, "name" | "definition" | "occurrences">;

export function symbolAt(
  doc: Doc,
  id: string,
  offset: number,
): Target | undefined {
  return macroAt(doc, id, offset) ?? indexSymbols(doc).at(id, offset);
}

const validName = /^[a-zA-Z_]\w*$/;
// Library headers read these names, so a new spelling would switch off the
// behavior they configure.
const librarySetting =
  /^_[_A-Z]|^NDEBUG$|_IMPLEMENTATION$|^(STBDS|CJSON|RAYMATH)_/;

function checkNewName(next: string, target: Target) {
  if (
    next.length > 128 ||
    (next.length - target.name.length) * target.occurrences.length >
      3 * 1024 * 1024
  )
    throw Error("The new name or resulting change is too long.");
  if (!validName.test(next) || keywords.has(next) || /^_[_A-Z]/.test(next))
    throw Error("Enter a valid, non-reserved C identifier.");
}

function replaceNames(doc: Doc, occurrences: Occurrence[], next: string): Doc {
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

function mentions(file: Doc, name: string) {
  const pattern = new RegExp("\\b" + name + "\\b");
  return (file.cells ?? [file]).some((part) => pattern.test(part.source));
}

export function prepareRename(
  doc: Doc,
  id: string,
  offset: number,
  files: Doc[] = [],
) {
  const index = indexSymbols(doc);
  const all = docWords(doc);
  const macro = macroAt(doc, id, offset);
  if (macro) return prepareMacroRename(doc, macro, all, files);
  const binding = index.at(id, offset);
  if (!binding)
    throw Error(
      "Place the caret on a variable, parameter, function or #define name from this document.",
    );
  const { name, ordinal } = binding;
  if (index.unread.has(name))
    throw Error("Resolve syntax errors or unsupported syntax before renaming.");
  if (binding.prototype)
    throw Error(
      `${name} is only declared here. Rename it in the file that defines it.`,
    );
  if (
    !validName.test(name) ||
    keywords.has(name) ||
    (binding.global && index.invalid.has(name)) ||
    index.ambiguous.has(binding) ||
    index.unsupported.has(name)
  )
    throw Error(
      `Cannot safely rename ${name}. It is reserved, declared more than once, or also names a type or constant.`,
    );
  // Scopes say nothing about a macro body or a conditional block. The rename is
  // still safe when the whole document uses the name for this one symbol,
  // because then every mention changes together.
  const named = usesOf(all, name);
  const inDirectives = named.filter((w) => w.directive);
  const lexical =
    inDirectives.length > 0 ||
    all.some((w) => /^(if|elif)/.test(w.directive ?? ""));
  if (
    lexical &&
    (named.length - inDirectives.length !== binding.occurrences.length ||
      findMacro(all, name) ||
      inDirectives.some((w) => w.pasted))
  )
    throw Error(
      `Cannot safely rename ${name} across these preprocessor directives, because the name has several meanings here.`,
    );
  const external = binding.global && !binding.internal && !doc.cells;
  const otherCode = files.filter(
    (f) => f.id !== doc.id && /\.[ch]$/.test(f.name),
  );
  if (external && otherCode.some((f) => mentions(f, name)))
    throw Error(
      "This name also occurs in another C file or header. Cross-file rename is unavailable.",
    );
  const target: Target = lexical ? { ...binding, occurrences: named } : binding;
  function apply(next: string) {
    checkNewName(next, target);
    if (
      next === name ||
      index.unsupported.has(next) ||
      (external && otherCode.some((f) => mentions(f, next))) ||
      all.some((w) => w.name === next && (lexical || w.directive))
    )
      throw Error(
        "This name conflicts with another declaration, type or directive.",
      );
    if (index.unread.has(next))
      throw Error(
        "This name occurs next to a syntax error. Resolve the error first.",
      );
    const rewritten = replaceNames(doc, target.occurrences, next);
    // Compare every use, in both directions. An inner declaration might
    // intercept a renamed use, or the new name might capture an existing use.
    const after = indexSymbols(rewritten);
    const renamed = after.bindings[ordinal];
    if (
      after.unread.has(next) ||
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

// Every mention changes together and the new name must be unused, so the
// compiler sees the same program whatever the macro expands to.
function prepareMacroRename(
  doc: Doc,
  target: Target,
  all: DocWord[],
  files: Doc[],
) {
  const { name } = target;
  if (keywords.has(name) || librarySetting.test(name))
    throw Error(`Cannot rename ${name}. The language or a library reads it.`);
  if (all.some((w) => w.name === name && w.pasted))
    throw Error(
      `Cannot safely rename ${name}. A macro builds other text from it with # or ##.`,
    );
  // A header sees the macros of the file that includes it, and the reverse.
  // Two .c files never see each other's.
  const connected = files.filter(
    (f) =>
      f.id !== doc.id &&
      (f.name.endsWith(".h") ||
        (doc.name.endsWith(".h") && /\.(c|ccnb)$/.test(f.name))),
  );
  if (connected.some((f) => mentions(f, name)))
    throw Error(
      `${name} also occurs in another file or header. Cross-file rename is unavailable.`,
    );
  function apply(next: string) {
    checkNewName(next, target);
    if (
      all.some((w) => w.name === next) ||
      connected.some((f) => mentions(f, next))
    )
      throw Error(
        `${next} is already used here or in a connected file. Choose another name.`,
      );
    return replaceNames(doc, target.occurrences, next);
  }
  return { doc, target, apply };
}
