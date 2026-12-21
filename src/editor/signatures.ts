import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode, Tree } from "@lezer/common";
import type { Doc } from "../model.ts";

export function declaratorId(node: SyntaxNode | null): SyntaxNode | null {
  while (node?.name.endsWith("Declarator")) node = node.firstChild;
  return node?.name === "Identifier" ? node : null;
}

// A small offline fallback for functions provided by the toolchain.
const standard = new Map(
  Object.entries({
    printf: ["format"],
    scanf: ["format"],
    fprintf: ["stream", "format"],
    fscanf: ["stream", "format"],
    sscanf: ["input", "format"],
    snprintf: ["buffer", "size", "format"],
    fopen: ["path", "mode"],
    fgets: ["buffer", "size", "stream"],
    fseek: ["stream", "offset", "origin"],
    fread: ["buffer", "size", "count", "stream"],
    fwrite: ["buffer", "size", "count", "stream"],
    memcpy: ["dest", "src", "bytes"],
    memset: ["dest", "value", "bytes"],
    strcpy: ["dest", "src"],
    strncpy: ["dest", "src", "count"],
    strcmp: ["left", "right"],
    malloc: ["bytes"],
    calloc: ["count", "size"],
    realloc: ["ptr", "bytes"],
    pow: ["base", "exponent"],
    atan2: ["y", "x"],
    plot: ["series", "x", "y"],
    InitWindow: ["width", "height", "title"],
    DrawRectangle: ["x", "y", "width", "height", "color"],
    DrawCircle: ["x", "y", "radius", "color"],
    DrawText: ["text", "x", "y", "fontSize", "color"],
    DrawLine: ["x1", "y1", "x2", "y2", "color"],
  }),
);

export function signatures(file: Doc, files: Doc[]) {
  const sources = [
    ...files.filter((f) => f.name.endsWith(".h") && f !== file),
    ...(file.cells?.filter((c) => c.kind === "declarations") ?? [file]),
  ];
  const result = new Map(standard);
  let budget = 512 * 1024;
  for (const { source } of sources) {
    if (source.length > budget) continue;
    budget -= source.length;
    const root = cppLanguage.parser.parse(source).topNode;
    for (let n = root.firstChild; n; n = n.nextSibling) {
      if (n.name !== "Declaration" && n.name !== "FunctionDefinition") continue;
      const decl = n.getChild("FunctionDeclarator");
      const id = decl?.getChild("Identifier");
      const params = decl?.getChild("ParameterList");
      if (!id || !params) continue;
      const names = params.getChildren("ParameterDeclaration").map((p) => {
        for (let child = p.firstChild; child; child = child.nextSibling) {
          const name = declaratorId(child);
          if (name) return source.slice(name.from, name.to);
        }
        return "";
      });
      if (names.some(Boolean)) result.set(source.slice(id.from, id.to), names);
    }
  }
  return result;
}

export function labelsAt(
  tree: Tree,
  read: (from: number, to: number) => string,
  pos: number,
  names: Map<string, string[]>,
) {
  let n: SyntaxNode | null = tree.resolveInner(pos, -1);
  while (n) {
    if (
      n.name === "ArgumentList" &&
      n.from < pos &&
      (pos < n.to || !n.getChild(")"))
    ) {
      const id = n.parent?.firstChild;
      if (id?.name !== "Identifier") return [];
      const params = names.get(read(id.from, id.to));
      if (!params) return [];
      const labels: { at: number; label: string }[] = [];
      let i = 0,
        start = true;
      for (let child = n.firstChild; child; child = child.nextSibling) {
        if (child.name === ",") {
          i++;
          start = true;
          continue;
        }
        if (
          ["(", ")", "LineComment", "BlockComment"].includes(child.name) ||
          child.type.isError
        )
          continue;
        if (start && params[i])
          labels.push({ at: child.from, label: params[i] });
        start = false;
      }
      return labels;
    }
    n = n.parent;
  }
  return [];
}
