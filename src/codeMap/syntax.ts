import type { SyntaxNode } from "@lezer/common";
import { declaredName } from "../editor/declarator.ts";
import type { Reference } from "./model.ts";

// Grammar-specific rules live here. Scopes, references between source units
// and the diagram work in terms of declarations, independently of Lezer.
export const declarator = (node: SyntaxNode) =>
  node.name === "Identifier" ||
  node.name === "FieldIdentifier" ||
  node.name.endsWith("Declarator");

// Quote the same /// and /** comments the editor highlights. Only take an
// adjacent comment so a file banner cannot become a function description.
export function documentation(node: SyntaxNode, source: string) {
  const start =
    node.parent?.name === "TemplateDeclaration" ? node.parent : node;
  const lines: string[] = [];
  let end = start.from;
  for (
    let prev = start.prevSibling;
    prev && end - prev.from <= 2000;
    prev = prev.prevSibling
  ) {
    if (!/^[ \t]*\r?\n[ \t]*$/.test(source.slice(prev.to, end))) break;
    const comment = source.slice(prev.from, prev.to);
    if (prev.name === "LineComment" && comment.startsWith("///")) {
      lines.unshift(comment.slice(3).trim());
      end = prev.from;
    } else {
      if (
        !lines.length &&
        prev.name === "BlockComment" &&
        comment.startsWith("/**")
      )
        lines.push(
          comment
            .slice(3, -2)
            .replace(/^[ \t]*\* ?/gm, "")
            .trim(),
        );
      break;
    }
    if (start.from - end > 2000) break;
  }
  return lines.join("\n").trim() || undefined;
}

export function bindings(node: SyntaxNode): SyntaxNode[] {
  if (node.name === "StructuredBindingDeclarator")
    return node.getChildren("Identifier");
  if (node.name === "ReferenceDeclarator" && node.firstChild)
    return bindings(node.firstChild);
  const name = declaredName(node) ?? declaredName(node, "FieldIdentifier");
  return name ? [name] : [];
}

export function parameterList(name: SyntaxNode) {
  const parent =
    name.type.isError || name.parent?.name === "ParenthesizedDeclarator"
      ? name.parent?.parent
      : name.parent;
  return parent?.name === "FunctionDeclarator"
    ? parent.getChild("ParameterList")
    : null;
}

// Only top-level commas separate inputs. In particular, keep expressions
// like lookup(x, y), (a, b) and "x,y" intact as one argument.
export function argumentsOf(
  call: SyntaxNode,
  snippet: (start: number, end: number) => string,
) {
  const list = call.getChild("ArgumentList");
  if (!list) return;
  const args: string[] = [];
  let start: number | undefined,
    end = 0;
  for (let child = list.firstChild; child; child = child.nextSibling) {
    if (child.type.isError) return;
    if (child.name === "(" || child.name.endsWith("Comment")) continue;
    if (child.name === "," || child.name === ")") {
      if (start !== undefined) args.push(snippet(start, end));
      else if (child.name === ",") return;
      start = undefined;
      if (args.length >= 100) break;
    } else {
      start ??= child.from;
      end = child.to;
    }
  }
  return args;
}

export function functionName(
  node: SyntaxNode,
  source: string,
): SyntaxNode | null {
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name === "FunctionDeclarator") {
      const first = child.firstChild;
      // The grammar can mistake a macro in the return type for the name,
      // leaving the actual identifier in a recovery node before the parameters.
      if (first?.name === "FunctionDeclarator") {
        const token = first.lastChild;
        if (
          token?.type.isError &&
          /^[a-zA-Z_]\w*$/.test(source.slice(token.from, token.to))
        )
          return token;
        return null;
      }
      if (
        first?.name === "ParenthesizedDeclarator" &&
        first.getChild("Identifier")
      )
        return first.getChild("Identifier");
      if (
        first &&
        ["Identifier", "FieldIdentifier", "ScopedIdentifier"].includes(
          first.name,
        )
      )
        return first;
    }
    if (child.name.endsWith("Declarator")) {
      const name = functionName(child, source);
      if (name) return name;
    }
  }
  return null;
}

// Describe the expression around a call without guessing its intent or
// claiming that a particular branch actually runs.
export function expressionContext(
  call: SyntaxNode,
  text: (node: SyntaxNode) => string,
) {
  let reason = "";
  for (
    let parent = call.parent;
    parent &&
    parent.name !== "FunctionDefinition" &&
    parent.name !== "LambdaExpression";
    parent = parent.parent
  ) {
    if (!reason) {
      if (parent.name === "InitDeclarator" && parent.firstChild)
        reason = "Initializes " + text(parent.firstChild);
      if (
        parent.name === "AssignmentExpression" &&
        parent.firstChild &&
        call.from >= parent.firstChild.to
      )
        reason = "Assignment to " + text(parent.firstChild);
      if (
        parent.name === "ArgumentList" &&
        parent.parent?.name === "CallExpression" &&
        parent.parent.firstChild
      )
        reason = "Argument to " + text(parent.parent.firstChild);
      if (parent.name === "ReturnStatement") reason = "Return value";
      if (parent.name === "ConditionClause") reason = "Condition";
    }
    if (parent.name === "IfStatement") {
      const condition = parent.getChild("ConditionClause");
      if (condition && call.from >= condition.to) {
        const otherwise = parent.getChild("else");
        const branch = otherwise && call.from >= otherwise.to ? "else of " : "";
        return [reason, branch + "if " + text(condition)]
          .filter(Boolean)
          .join(" · ");
      }
    }
    if (
      [
        "ForStatement",
        "ForRangeLoop",
        "WhileStatement",
        "DoStatement",
      ].includes(parent.name)
    )
      return [reason, "In " + text(parent.firstChild!) + " loop"]
        .filter(Boolean)
        .join(" · ");
  }
  return reason;
}

export function access(node: SyntaxNode): Reference["kind"] {
  while (node.parent?.name === "ParenthesizedExpression") node = node.parent;
  let subscript = false;
  while (
    node.parent?.name === "SubscriptExpression" &&
    node.parent.firstChild?.from === node.from
  ) {
    subscript = true;
    node = node.parent;
  }
  const parent = node.parent;
  if (parent?.name === "UpdateExpression")
    return subscript ? "Update element" : "Update";
  if (
    parent?.name === "AssignmentExpression" &&
    parent.firstChild?.from === node.from
  ) {
    // A write through a pointer does not assign to the pointer.
    if (parent.parent?.name === "PointerExpression") return "Use";
    if (parent.getChild("UpdateOp"))
      return subscript ? "Update element" : "Update";
    return subscript ? "Write element" : "Write";
  }
  return "Use";
}
