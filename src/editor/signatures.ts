import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode, Tree } from "@lezer/common";
import type { Doc } from "../model.ts";
import { resolveInclude } from "../paths.ts";

export function declaratorId(node: SyntaxNode | null): SyntaxNode | null {
  while (node?.name.endsWith("Declarator")) node = node.firstChild;
  return node?.name === "Identifier" ? node : null;
}

type Slot = [display: string, label: string];
export type Signature = [result: string, parameters: Slot[]];

// The functions of the C library. They are a third of Clover's own code, so
// they load after it started. main.tsx asks for them then.
let standard: Map<string, Signature> | undefined;
export async function loadLibraryFunctions() {
  const { default: functions } = await import("./parameters.generated.json", {
    with: { type: "json" },
  });
  standard ??= new Map(Object.entries(functions) as [string, Signature][]);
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

function index(part: Source, liveTree?: Tree) {
  const found = cached.get(part);
  if (found) return found;
  const { source } = part;
  const functions = new Map<string, Signature>();
  const includes: string[] = [];
  const tree =
    liveTree?.length === source.length
      ? liveTree
      : cppLanguage.parser.parse(source);
  const text = (node: SyntaxNode) =>
    source.slice(node.from, node.to).replace(/\s+/g, " ").trim();
  for (let n = tree.topNode.firstChild; n; n = n.nextSibling) {
    if (n.name === "PreprocDirective") {
      const header = /^#\s*include\s*[<"]([^">]+)[">]/.exec(text(n));
      if (header) includes.push(header[1]);
      continue;
    }
    if (n.name !== "Declaration" && n.name !== "FunctionDefinition") continue;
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
      const result = source
        .slice(n.from, decl.from)
        .replace(/\b(static|inline|extern)\s+/g, "")
        .trim();
      functions.set(text(id), [result, slots]);
    }
  }
  const value = { functions, includes };
  cached.set(part, value);
  return value;
}

export function signatures(
  file: Doc,
  files: Doc[],
  live?: { part: Source; tree: Tree },
) {
  const result = new Map(standard);
  const visited = new Set<Source>();
  const headers = new Map(
    files.filter((f) => f.name.endsWith(".h")).map((f) => [f.name, f]),
  );
  function visit(part: Source, path = file.name) {
    if (visited.has(part)) return;
    visited.add(part);
    const entry = index(part, part === live?.part ? live.tree : undefined);
    for (const name of entry.includes) {
      const header = resolveInclude(headers, path, name);
      if (header) visit(header, header.name);
    }
    for (const [name, signature] of entry.functions)
      result.set(name, signature);
  }
  for (const part of file.cells?.filter((c) => c.kind !== "markdown") ?? [file])
    visit(part);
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
export type Call = NonNullable<ReturnType<typeof callAt>>;
