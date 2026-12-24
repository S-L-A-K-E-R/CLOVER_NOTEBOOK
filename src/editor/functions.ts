import type { SyntaxNode, Tree } from "@lezer/common";

// The functions that a file defines, also inside classes and namespaces.
export type FunctionNode = {
  // With the names around it, such as "geometry::Circle::area".
  name: string;
  // Its own name in the source.
  id: SyntaxNode;
  definition: SyntaxNode;
  declarator: SyntaxNode;
  // Absent for "= default", "= delete" and a try block instead of a body.
  body: SyntaxNode | null;
  // Other files can't use it: static, or in a namespace without a name.
  hidden: boolean;
};

type Place = { path: string[]; hidden: boolean };

const identifiers = new Set([
  "Identifier",
  "FieldIdentifier",
  "DestructorName",
  "OperatorName",
]);

// "Circle::area<int>" is the name Circle::area with area as its own part.
function nameOf(node: SyntaxNode, text: (node: SyntaxNode) => string) {
  let id: SyntaxNode | null = node;
  while (id && !identifiers.has(id.name)) {
    id =
      id.name === "TemplateFunction" || id.name === "TemplateMethod"
        ? id.firstChild
        : id.name.startsWith("Scoped")
          ? id.lastChild
          : null;
  }
  if (!id) return;
  return {
    id,
    path: text(node)
      .replace(/<(?!=|<)[^()]*>(?=::|$)/g, "")
      .replace(/\s+/g, "")
      // "operatorint" would be another name.
      .replace(/^operator(?=\w)/, "operator "),
  };
}

export function functionDeclarator(definition: SyntaxNode) {
  let node = definition.firstChild;
  while (node && !/(Declarator|^OperatorCast)$/.test(node.name))
    node = node.nextSibling;
  while (node && /^(Pointer|Reference)Declarator$/.test(node.name)) {
    let inner = node.firstChild;
    while (inner && !inner.name.endsWith("Declarator"))
      inner = inner.nextSibling;
    node = inner;
  }
  return node?.name === "FunctionDeclarator" || node?.name === "OperatorCast"
    ? node
    : null;
}

export function functionsIn(tree: Tree, source: string): FunctionNode[] {
  const text = (node: SyntaxNode) => source.slice(node.from, node.to);
  const found: FunctionNode[] = [];
  function inside(node: SyntaxNode | null, place: Place) {
    for (let child = node?.firstChild; child; child = child.nextSibling)
      visit(child, place);
  }
  function visit(node: SyntaxNode, place: Place) {
    switch (node.name) {
      case "NamespaceDefinition": {
        const names = node.getChildren("Identifier").map((name) => text(name));
        return inside(node.getChild("CompoundStatement"), {
          path: [...place.path, ...names],
          hidden: place.hidden || !names.length,
        });
      }
      case "ClassSpecifier":
      case "StructSpecifier":
      case "UnionSpecifier": {
        const members = node.getChild("FieldDeclarationList");
        const name =
          node.getChild("TypeIdentifier") ??
          node.getChild("ScopedTypeIdentifier") ??
          node.getChild("TemplateType")?.firstChild;
        if (!members) return;
        return inside(members, {
          ...place,
          path: name ? [...place.path, text(name)] : place.path,
        });
      }
      case "LinkageSpecification":
        inside(node.getChild("CompoundStatement"), place);
        return inside(node, place);
      case "TemplateDeclaration":
      case "FriendDeclaration":
      case "Declaration":
      case "FieldDeclaration":
      case "TypeDefinition":
        return inside(node, place);
      case "FunctionDefinition": {
        const declarator = functionDeclarator(node);
        if (!declarator) return;
        const conversion = declarator.name === "OperatorCast";
        const own = conversion
          ? {
              id: declarator.getChild("operator") ?? declarator,
              path: text(declarator)
                .replace(/\([^]*/, "")
                .trim(),
            }
          : declarator.firstChild && nameOf(declarator.firstChild, text);
        if (!own) return;
        found.push({
          name: [...place.path, own.path].join("::"),
          id: own.id,
          definition: node,
          declarator,
          body: node.getChild("CompoundStatement"),
          hidden: place.hidden || !!node.getChild("static"),
        });
      }
    }
  }
  inside(tree.topNode, { path: [], hidden: false });
  return found;
}
