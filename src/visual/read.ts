import { parser } from "@lezer/cpp";
import type { SyntaxNode } from "@lezer/common";
import { Text } from "@codemirror/state";
import { declaredName } from "../editor/declarator.ts";
import { functionName, parameterList } from "../codeMap/syntax.ts";
import { emit } from "./emit.ts";
import {
  block,
  field,
  group,
  input,
  operatorKinds,
  type Block,
  type Field,
  type Group,
  type Kind,
  type Part,
} from "./model.ts";

type Span = { from: number; to: number };
type Slot = Span & { part: Part };

function tokens(node: SyntaxNode) {
  const result: SyntaxNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling)
    result.push(child);
  return result;
}

const comment = (node: SyntaxNode) => node.name.endsWith("Comment");
const operands = (node: SyntaxNode) => tokens(node).filter((c) => !comment(c));
const slot = ({ from, to }: Span, part: Part): Slot => ({ from, to, part });

// Capture the grammar's boundaries, then release the syntax tree. A construct
// that does not fit an editable template remains a verbatim source block.
// Even unfinished input must survive going into and out of the editor.
export function readProgram(source: string, cell = false) {
  if (source.length > 2 * 1024 * 1024)
    throw Error("Open a smaller file or cell to edit it visually.");
  const lines = Text.of(source.split("\n"));
  const tree = parser.parse(source + "\n");
  let remaining = 24000;
  let incomplete = false;
  tree.iterate({
    enter(n) {
      if (n.type.isError) incomplete = true;
    },
  });
  const text = (node: Span) => source.slice(node.from, node.to);
  const line = (node: Span) =>
    lines.lineAt(Math.min(node.from, source.length)).number;
  function trim({ from, to }: Span) {
    to = Math.min(source.length, to);
    while (from < to && /\s/.test(source[from])) from++;
    while (to > from && /\s/.test(source[to - 1])) to--;
    return { from, to };
  }
  function property(
    node: Span,
    label: string,
    control: Field["control"] = "plain",
  ) {
    return slot(node, field(label, text(node), control));
  }
  function verbatim(node: Span, value = false) {
    return {
      ...block(
        value ? "Expression" : "Source",
        field(value ? "Expression" : "Source", text(node), "code"),
      ),
      line: line(node),
    };
  }
  function template(
    node: Span,
    kind: Kind,
    slots: Slot[],
    value = false,
  ): Block {
    const parts: Part[] = [];
    let cursor = node.from;
    for (const entry of slots.sort((a, b) => a.from - b.from)) {
      if (entry.from < cursor || entry.to > node.to || entry.to < entry.from)
        return verbatim(node, value);
      if (entry.from > cursor) parts.push(source.slice(cursor, entry.from));
      parts.push(entry.part);
      cursor = entry.to;
    }
    if (cursor < node.to) parts.push(source.slice(cursor, node.to));
    return { ...block(kind, ...parts), line: line(node) };
  }
  function series(
    bounds: Span,
    role: Group["role"],
    label: string,
    entries: { span: Span; child: Block }[],
  ) {
    const gaps: string[] = [];
    let cursor = bounds.from;
    for (const { span } of entries) {
      gaps.push(source.slice(cursor, span.from));
      cursor = span.to;
    }
    gaps.push(source.slice(cursor, bounds.to));
    return {
      ...group(
        role,
        label,
        entries.map((e) => e.child),
      ),
      gaps,
    };
  }
  function argumentsList(
    node: SyntaxNode,
    role: "items" | "arguments" | "parameters",
  ) {
    const inner = { from: node.from + 1, to: node.to - 1 };
    const params = role === "parameters";
    const nodes = tokens(node).slice(1, -1);
    const entries: { span: Span; child: Block }[] = [];
    let start = inner.from;
    let pending: SyntaxNode[] = [];
    function append(end: number) {
      const span = trim({ from: start, to: end });
      if (span.to <= span.from) return;
      const child = pending[0];
      if (
        pending.length !== 1 ||
        child.from !== span.from ||
        child.to !== span.to
      ) {
        entries.push({
          span,
          child: params
            ? block("Parameter", field("Type", text(span), "type"))
            : verbatim(span, true),
        });
      } else if (params) {
        if (text(span) === "void" && !nodes.some((t) => t.name === ",")) return;
        const name = declaredName(child);
        const slots = name
          ? [
              property(
                trim({ from: child.from, to: name.from }),
                "Type",
                "type",
              ),
              property(name, "Name", "name"),
            ]
          : [property(child, "Type", "type")];
        entries.push({ span, child: template(child, "Parameter", slots) });
      } else entries.push({ span, child: expression(child) });
    }
    for (const child of nodes) {
      if (child.name === ",") {
        append(child.from);
        start = child.to;
        pending = [];
      } else pending.push(child);
    }
    append(inner.to);
    const list: Group = series(
      inner,
      role,
      params ? "Parameters" : role === "items" ? "Items" : "Arguments",
      entries,
    );
    if (params && text(inner).trim() === "void") list.empty = "void";
    return slot(inner, list);
  }
  function call(node: SyntaxNode, statement?: Span) {
    const name = node.firstChild,
      args = node.getChild("ArgumentList");
    if (!name || !args || text(args).at(-1) !== ")")
      return verbatim(statement ?? node, !statement);
    const kind = !statement
      ? "Result"
      : ["puts", "printf"].includes(text(name))
        ? "Print"
        : text(name) === "scanf"
          ? "Read"
          : "Call";
    return template(
      statement ?? node,
      kind,
      [property(name, "Function"), argumentsList(args, "arguments")],
      !statement,
    );
  }
  const socket = (node: SyntaxNode, label: string) =>
    slot(node, input(label, expression(node)));
  function expression(node: SyntaxNode): Block {
    if (--remaining < 0)
      throw Error(
        "Too many blocks to edit at once. Open a smaller file or cell.",
      );
    const raw = text(node);
    const parts = operands(node);
    switch (node.name) {
      case "Number":
      case "Boolean":
        return template(node, "Number", [property(node, "Value", "number")]);
      case "String":
        // Preserve C-specific escapes that JSON cannot round-trip.
        try {
          const value = JSON.parse(raw);
          if (typeof value === "string" && JSON.stringify(value) === raw)
            return template(node, "Text", [
              slot(node, field("Text", value, "text")),
            ]);
        } catch {
          /* Leave the original literal editable as an expression. */
        }
        break;
      case "Identifier":
      case "ScopedIdentifier":
        return template(node, "Reference", [property(node, "Variable")]);
      case "CallExpression":
        return call(node);
      case "InitializerList":
        if (raw.endsWith("}"))
          return template(node, "List", [argumentsList(node, "items")], true);
        break;
      case "ParenthesizedExpression":
        if (
          parts.length === 3 &&
          parts[0].name === "(" &&
          parts[2].name === ")"
        ) {
          const child = expression(parts[1]);
          return {
            ...child,
            parts: [
              source.slice(node.from, parts[1].from),
              ...child.parts,
              source.slice(parts[1].to, node.to),
            ],
          };
        }
        break;
      case "BinaryExpression": {
        if (parts.length !== 3) break;
        const [left, op, right] = parts;
        const kind = operatorKinds.Compare.includes(text(op))
          ? "Compare"
          : operatorKinds.Logic.includes(text(op))
            ? "Logic"
            : "Operation";
        return template(
          node,
          kind,
          [
            socket(left, "Left"),
            property(op, "Operator", "operator"),
            socket(right, "Right"),
          ],
          true,
        );
      }
      case "UnaryExpression":
      case "PointerExpression": {
        const operand = parts.at(-1);
        if (!operand) break;
        const op = trim({ from: node.from, to: operand.from });
        if (operatorKinds.Unary.includes(text(op)))
          return template(
            node,
            "Unary",
            [property(op, "Operator", "operator"), socket(operand, "Value")],
            true,
          );
        break;
      }
      case "SubscriptExpression":
        if (parts.length === 4)
          return template(
            node,
            "Lookup",
            [socket(parts[0], "Array"), socket(parts[2], "Index")],
            true,
          );
        break;
      case "ConditionalExpression":
        if (parts.length === 3)
          return template(
            node,
            "Choose",
            [
              socket(parts[0], "Condition"),
              socket(parts[1], "Yes"),
              socket(parts[2], "No"),
            ],
            true,
          );
        break;
    }
    return verbatim(node, true);
  }

  function declaration(node: SyntaxNode, parts: SyntaxNode[]) {
    if (parts.some((c) => c.name === ",")) return verbatim(node);
    const init = parts.find((c) => c.name === "InitDeclarator");
    const base =
      init?.firstChild ??
      parts.find(
        (c) => c.name === "Identifier" || c.name.endsWith("Declarator"),
      );
    if (!base || base.name === "StructuredBindingDeclarator")
      return verbatim(node);
    const name = declaredName(base);
    if (!name || parameterList(name) || text(base).includes("{"))
      return verbatim(node);
    const type = trim({ from: node.from, to: name.from });
    if (!text(type) || /[{}();]/.test(text(type))) return verbatim(node);
    const slots = [
      property(type, "Type", "type"),
      property(name, "Name", "name"),
    ];
    const array = base.name === "ArrayDeclarator";
    if (array) {
      const size = trim({
        from: base.getChild("[")?.to ?? base.from,
        to: base.getChild("]")?.from ?? base.to,
      });
      slots.push(property(size, "Size"));
    }
    if (
      init &&
      init.lastChild &&
      init.lastChild !== base &&
      init.lastChild.from >= base.to
    )
      slots.push(socket(init.lastChild, "Value"));
    return template(node, array ? "Array" : "Variable", slots);
  }

  function statement(node: SyntaxNode, span: Span): Block {
    if (--remaining < 0)
      throw Error(
        "Too many blocks to edit at once. Open a smaller file or cell.",
      );
    const parts = operands(node);
    if (comment(node))
      return template(span, "Comment", [property(span, "Comment", "code")]);
    if (node.name === "PreprocDirective") {
      const header =
        node.getChild("SystemLibString") ?? node.getChild("String");
      if (header && node.getChild("#include"))
        return template(span, "Include", [property(header, "Header")]);
      const name = node.getChild("Identifier"),
        value = node.getChild("PreprocArg");
      if (name && node.getChild("#define") && value && !node.getChild("("))
        return template(span, "Define", [
          property(name, "Name", "name"),
          property(trim(value), "Value"),
        ]);
    }
    if (node.name === "NamespaceDefinition") {
      const body = node.getChild("CompoundStatement"),
        name = node.getChild("Identifier");
      if (body && name)
        return template(span, "Namespace", [
          property(name, "Name", "name"),
          bodySlot(body, "Contents", true),
        ]);
    }
    if (node.name === "FunctionDefinition") {
      const name = functionName(node, source),
        body = node.getChild("CompoundStatement");
      const params = name && parameterList(name);
      if (
        !name ||
        !params ||
        !body ||
        name.type.isError ||
        text(params).at(-1) !== ")"
      )
        return verbatim(span);
      const result = trim({ from: node.from, to: name.from });
      const slots = [
        property(name, "Name", name.name === "Identifier" ? "name" : "plain"),
        argumentsList(params, "parameters"),
        bodySlot(body, "Body"),
      ];
      if (result.from < result.to)
        slots.push(property(result, "Return type", "type"));
      return template(span, "Function", slots);
    }
    if (node.name === "Declaration") return declaration(node, parts);
    if (node.name === "ExpressionStatement" && parts.length === 1) {
      const exp = parts[0],
        args = operands(exp);
      if (exp.name === "CallExpression") return call(exp, span);
      if (exp.name === "AssignmentExpression" && args.length >= 2) {
        const left = args[0],
          right = args.at(-1)!;
        const op = trim({ from: left.to, to: right.from });
        if (operatorKinds.Assign.includes(text(op)))
          return template(span, "Assign", [
            property(left, "Target"),
            property(op, "Operator", "operator"),
            socket(right, "Value"),
          ]);
      }
      if (exp.name === "UpdateExpression" && args.length === 2) {
        const op = args.find((c) => c.name === "UpdateOp"),
          target = args.find((c) => c !== op);
        if (op && target)
          return template(span, "Change", [
            property(target, "Target"),
            property(op, "Operator", "operator"),
          ]);
      }
    }
    if (node.name === "ReturnStatement")
      return template(
        span,
        "Return",
        parts[1] ? [socket(parts[1], "Value")] : [],
      );
    if (node.name === "BreakStatement") return template(span, "Break", []);
    if (node.name === "ContinueStatement")
      return template(span, "Continue", []);
    const clause =
      node.getChild("ConditionClause") ??
      (node.name === "DoStatement"
        ? node.getChild("ParenthesizedExpression")
        : null);
    if (clause && operands(clause).length === 3) {
      const test = operands(clause)[1];
      if (test.name === "Declaration") return verbatim(span);
      const slots = [socket(test, "Condition")];
      const branches = parts.filter(
        (c) => c.name.endsWith("Statement") || c.name === "ForRangeLoop",
      );
      if (!branches.length) return verbatim(span);
      if (node.name === "IfStatement") {
        slots.push(bodySlot(branches[0], "Then"));
        if (branches[1]) slots.push(bodySlot(branches[1], "Else"));
        return template(span, "If", slots);
      }
      const kind =
        node.name === "WhileStatement"
          ? "While"
          : node.name === "DoStatement"
            ? "Do"
            : "Switch";
      return template(span, kind, [...slots, bodySlot(branches[0], "Body")]);
    }
    if (node.name === "ForStatement") {
      const opening = node.getChild("("),
        closing = node.getChild(")"),
        body = parts.at(-1);
      const spec = parts.slice(2, -2);
      if (opening && closing && body && spec.length === 3) {
        const first = trim({ from: opening.to, to: spec[0].to });
        if (source[first.to - 1] === ";") first.to--;
        return template(span, "For", [
          property(first, "Start"),
          socket(spec[1], "Condition"),
          property(spec[2], "Advance"),
          bodySlot(body, "Body"),
        ]);
      }
    }
    return verbatim(span);
  }

  function bodySlot(node: SyntaxNode, label: string, file = false): Slot {
    const braced = node.name === "CompoundStatement";
    if (braced && text(node).endsWith("}")) {
      const content = sequence(
        node,
        { from: node.from + 1, to: node.to - 1 },
        label,
        file,
      );
      content.braces = "braced";
      return slot(node, content);
    }
    return slot(
      node,
      group(
        "flow",
        label,
        [braced ? verbatim(node) : statement(node, node)],
        "single",
      ),
    );
  }
  function sequence(
    node: SyntaxNode,
    span: Span,
    label: string,
    file: boolean,
  ): Group {
    const entries: { span: Span; child: Block }[] = [];
    for (const child of tokens(node)) {
      if (child.from < span.from || child.from >= span.to) continue;
      const range = trim(child);
      if (range.to <= range.from || range.to > span.to) continue;
      entries.push({ span: range, child: statement(child, range) });
    }
    return series(span, file ? "file" : "flow", label, entries);
  }
  const body = sequence(
    tree.topNode,
    { from: 0, to: source.length },
    cell ? "Cell" : "File",
    !cell,
  );
  const program = block("Program", body);
  if (emit(program) !== source)
    throw Error(
      "This source could not be preserved exactly. You can still edit it as text.",
    );
  return { program, incomplete };
}
