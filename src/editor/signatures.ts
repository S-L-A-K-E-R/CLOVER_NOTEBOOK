import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode, Tree } from "@lezer/common";
import { isHeader } from "../language.ts";
import type { Doc } from "../model.ts";
import { basename, resolveInclude } from "../paths.ts";
import { includeFolders } from "../project/projectOptions.ts";

export function declaratorId(node: SyntaxNode | null): SyntaxNode | null {
  while (node?.name.endsWith("Declarator")) node = node.firstChild;
  return node?.name === "Identifier" ? node : null;
}

type Slot = [display: string, label: string];
export type Signature = [result: string, parameters: Slot[]];

// The functions of the C library. They are a third of Clover's own code, so
// they load after it started. main.tsx asks for them then.
let standard: Map<string, Signature> | undefined;
// What only C23 has. Older programs can use these names for their own functions.
let addedInC23: Map<string, Signature> | undefined;
export async function loadLibraryFunctions() {
  const { default: lists } = await import("./parameters.generated.json", {
    with: { type: "json" },
  });
  const read = (list: object) =>
    new Map(Object.entries(list) as [string, Signature][]);
  standard ??= read(lists.functions);
  addedInC23 ??= read(lists.c23);
}
// Until they are here, any name could be one of them, so refuse to rename it.
export const isLibraryFunction = (name: string) =>
  !standard || standard.has(name);
type Source = { source: string };
type Index = { includes: string[]; functions: Map<string, Signature> };
const cached = new WeakMap<Source, Index>();

export function declaredName(
  n: SyntaxNode,
  kind: "Identifier" | "TypeIdentifier" = "Identifier",
): SyntaxNode | null {
  if (n.name === kind) return n;
  for (let child = n.firstChild; child; child = child.nextSibling) {
    if (child.name === kind || child.name.endsWith("Declarator")) {
      const name = declaredName(child, kind);
      if (name) return name;
    }
  }
  return null;
}

// Some headers put the result in a macro: CJSON_PUBLIC(char *) cJSON_Print(...).
// The parser cannot follow that, so take the macro away.
const wrappedResult =
  /^([A-Z][A-Z0-9_]*)\(([^()\n]*[\w*])\s*\)(?=\s+\**\w+\s*\()/gm;

function index(part: Source, liveTree?: Tree) {
  const found = cached.get(part);
  if (found) return found;
  const live = liveTree?.length === part.source.length ? liveTree : undefined;
  const source = live ? part.source : part.source.replace(wrappedResult, "$2");
  const functions = new Map<string, Signature>();
  const includes: string[] = [];
  const tree = live ?? cppLanguage.parser.parse(source);
  const text = (node: SyntaxNode) =>
    source.slice(node.from, node.to).replace(/\s+/g, " ").trim();
  function readAll(parent: SyntaxNode) {
    for (let n = parent.firstChild; n; n = n.nextSibling) read(n);
  }
  function read(n: SyntaxNode) {
    // Headers that C++ can also use are inside extern "C" { ... }.
    if (n.name === "LinkageSpecification")
      return readAll(n.getChild("CompoundStatement") ?? n);
    // After "API type CALL f(int);" the parser takes all that follows for the
    // body of f.
    const body = n.getChild("CompoundStatement");
    if (n.name === "FunctionDefinition" && body && source[body.from] !== "{")
      readAll(body);
    if (n.name === "PreprocDirective") {
      const header = /^#\s*include\s*[<"]([^">]+)[">]/.exec(text(n));
      if (header) includes.push(header[1]);
      return;
    }
    if (n.name !== "Declaration" && n.name !== "FunctionDefinition") return;
    for (let child = n.firstChild; child; child = child.nextSibling) {
      let decl: SyntaxNode | null = child;
      while (decl?.name === "PointerDeclarator") decl = decl.firstChild;
      if (decl?.name !== "FunctionDeclarator") continue;
      const id = declaredName(decl),
        params = decl.getChild("ParameterList");
      if (!id || !params) continue;
      const slots: Slot[] = params
        .getChildren("ParameterDeclaration")
        .map((p) => {
          const name = declaredName(p);
          return [text(p), name ? text(name) : ""];
        });
      if (slots.length === 1 && slots[0][0] === "void") slots.pop();
      if (/\.\.\.\s*\)$/.test(text(params))) slots.push(["...", ""]);
      // Without macros such as SQLITE_API, which say nothing about the call.
      let result = "";
      let from = n.from;
      for (const macro of n.getChildren("Macro"))
        if (macro.to <= decl.from) {
          result += source.slice(from, macro.from);
          from = macro.to;
        }
      result = (result + source.slice(from, decl.from))
        .replace(/\/\*[^]*?\*\/|\/\/.*/g, "")
        .replace(/\b(static|inline|extern)\s+/g, "")
        // The parser takes some of them for a part of the type.
        .replace(/^\s*[A-Z][A-Z0-9_]+\s+(?=[a-z])/, "")
        .trim();
      // The parser lost its way in a header full of macros.
      if (/[#;{]/.test(result + slots.join())) continue;
      functions.set(text(id), [result, slots]);
    }
  }
  readAll(tree.topNode);
  const value = { functions, includes };
  cached.set(part, value);
  return value;
}

const isNamed = ([, parameters]: Signature) =>
  parameters.some(([, label]) => label);

export function signatures(
  file: Doc,
  files: Doc[],
  live?: { part: Source; tree: Tree },
  // What a header of a library offers. See librarySignatures.ts.
  library: (
    header: string,
  ) => Iterable<ReadonlyMap<string, Signature>> = () => [],
) {
  const result = new Map([...(standard ?? []), ...(addedInC23 ?? [])]);
  const own = new Map<string, Signature>();
  const folders = includeFolders(files, file.name);
  const visited = new Set<Source>();
  const headers = new Map(
    files.filter((f) => isHeader(f.name)).map((f) => [f.name, f]),
  );
  // Projects often keep headers in a folder that only their build file names.
  let byName: Map<string, Doc[]> | undefined;
  function elsewhere(include: string) {
    if (!byName) {
      byName = new Map();
      for (const header of headers.values()) {
        const name = basename(header.name);
        const same = byName.get(name);
        if (same) same.push(header);
        else byName.set(name, [header]);
      }
    }
    const found = byName
      .get(basename(include))
      ?.filter((f) => f.name.endsWith("/" + include));
    return found?.length === 1 ? found[0] : undefined;
  }
  function visit(part: Source, path = file.name) {
    if (visited.has(part)) return;
    visited.add(part);
    const entry = index(part, part === live?.part ? live.tree : undefined);
    for (const name of entry.includes) {
      for (const functions of library(name))
        for (const [fn, signature] of functions) result.set(fn, signature);
      const header =
        resolveInclude(headers, path, name, folders) ?? elsewhere(name);
      if (header) visit(header, header.name);
    }
    for (const [name, signature] of entry.functions) own.set(name, signature);
  }
  for (const part of file.cells?.filter((c) => c.kind !== "markdown") ?? [file])
    visit(part);
  for (const [name, signature] of own) {
    // A header such as mpfr.h has only types. Keep the names we know.
    const known = result.get(name);
    if (
      known &&
      known[1].length === signature[1].length &&
      isNamed(known) &&
      !isNamed(signature)
    )
      continue;
    result.set(name, signature);
  }
  return result;
}

// The arguments of the call whose name is at this position.
function calledAt(tree: Tree, pos: number) {
  for (const side of [-1, 1] as const) {
    const name = tree.resolveInner(pos, side);
    const call = name.name === "Identifier" ? name.parent : null;
    if (call?.name === "CallExpression" && call.firstChild?.from === name.from)
      return call.getChild("ArgumentList");
  }
  return null;
}

export function callAt(
  tree: Tree,
  read: (from: number, to: number) => string,
  pos: number,
  names: Map<string, Signature>,
  // Also find the call when the position is on its name.
  onName = false,
) {
  let n: SyntaxNode | null = tree.resolveInner(pos, -1);
  const named = onName ? calledAt(tree, pos) : null;
  if (named) n = named;
  while (n) {
    if (
      n.name === "ArgumentList" &&
      (n === named || (n.from < pos && (pos < n.to || !n.getChild(")"))))
    ) {
      const id = n.parent?.firstChild;
      if (id?.name !== "Identifier") return;
      const name = read(id.from, id.to),
        signature = names.get(name);
      if (!signature) return;
      const [result, parameters] = signature;
      const labels: { at: number; label: string }[] = [];
      let i = 0,
        active = 0,
        start = true;
      for (let child = n.firstChild; child; child = child.nextSibling) {
        if (child.name === ",") {
          i++;
          if (child.to <= pos) active = i;
          start = true;
          continue;
        }
        if (
          ["(", ")", "LineComment", "BlockComment"].includes(child.name) ||
          child.type.isError
        )
          continue;
        if (start && parameters[i]?.[1])
          labels.push({ at: child.from, label: parameters[i][1] });
        start = false;
      }
      if (parameters.at(-1)?.[0] === "...")
        active = Math.min(active, parameters.length - 1);
      // No argument is the current one while the pointer is on the name.
      if (n === named) active = -1;
      return { pos, name, result, parameters, active, labels };
    }
    n = n.parent;
  }
}
export type Call = NonNullable<ReturnType<typeof callAt>> & {
  // More functions of that name that fit, in C++
  others?: { name: string; result: string; parameters: Slot[] }[];
};
