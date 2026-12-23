import type { SyntaxNode } from "@lezer/common";

export function declaredName(
  n: SyntaxNode,
  kind: "Identifier" | "TypeIdentifier" | "FieldIdentifier" = "Identifier",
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
