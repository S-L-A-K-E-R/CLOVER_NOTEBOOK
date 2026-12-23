import {
  block,
  field,
  group,
  input,
  named,
  groups,
  type Block,
  type Index,
} from "./model.ts";

export const number = (value = "0") =>
  block("Number", field("Value", value, "number"));
export const text = (value = "Hello, Clover!") =>
  block("Text", field("Text", value, "text"));
export const reference = (name: string) =>
  block("Reference", field("Variable", name));
const operator = (op: string) => field("Operator", op, "operator");
const name = (value: string) => field("Name", value, "name");
const type = () => field("Type", "int", "type");
const body = (label = "Body", items: Block[] = []) =>
  group("flow", label, items, "braced");
const args = (values: Block[]) => group("arguments", "Arguments", values);
const output = (value: Block) =>
  block(
    "Stream",
    field("Stream", "std::cout"),
    " << ",
    { ...args([value, text("\n")]), separator: " << " },
    ";",
  );
const value = (node = number()) => input("Value", node);
export const parameter = (param = "input") =>
  block("Parameter", type(), " ", name(param));
const result = () => block("Return", "return ", value(), ";");
const comparison = (left = number(), right = number("1")) =>
  block(
    "Compare",
    "(",
    input("Left", left),
    " ",
    operator("<"),
    " ",
    input("Right", right),
    ")",
  );
const list = () =>
  block(
    "List",
    "{",
    group("items", "Items", [number("1"), number("2"), number("3")]),
    "}",
  );

function fn(fnName: string, main: boolean, cpp: boolean) {
  const parameters = group(
    "parameters",
    "Parameters",
    main ? [] : [parameter()],
  );
  if (!cpp) parameters.empty = "void";
  return block(
    "Function",
    field("Return type", "int", "type"),
    " ",
    name(fnName),
    "(",
    parameters,
    ") ",
    body("Body", [result()]),
  );
}

export function call(fnName: string, values: Block[], expression: boolean) {
  return block(
    expression ? "Result" : "Call",
    field("Function", fnName),
    "(",
    args(values),
    expression ? ")" : ");",
  );
}

export function callFor(fn: Block, expression: boolean) {
  const parameters = groups(fn).find((part) => part.role === "parameters");
  return call(
    named(fn),
    parameters?.items.map(() => number()) ?? [],
    expression,
  );
}

export const palette = {
  File: [
    "Main",
    "Function",
    "Include",
    "Define",
    "Namespace",
    "Struct",
    "Class",
  ],
  Statements: [
    "Variable",
    "Array",
    "Assign",
    "Change",
    "Call",
    "Print number",
    "Print text",
    "Read number",
    "Return",
  ],
  Control: [
    "If",
    "If / else",
    "Repeat",
    "For each",
    "While",
    "Do while",
    "Break",
    "Continue",
  ],
  Values: [
    "Number",
    "Text",
    "Reference",
    "Operation",
    "Compare",
    "Logic",
    "Unary",
    "Function result",
    "List",
    "Lookup",
    "Choose",
    "Expression",
  ],
  Other: ["Comment", "Source"],
} as const;
export type Tool = (typeof palette)[keyof typeof palette][number];
export const valueTool = (tool: Tool) => palette.Values.some((t) => t === tool);
export function toolsFor(file: boolean, cpp = false, members = false) {
  return Object.entries(palette)
    .map(([category, tools]) => ({
      category,
      tools: (tools as readonly Tool[]).filter((tool) => {
        if (!cpp && ["Class", "Namespace", "For each"].includes(tool))
          return false;
        if (
          members &&
          (["Main", "Namespace", "Include", "Define"].includes(tool) ||
            (!cpp && tool === "Function"))
        )
          return false;
        if (category === "File") return file;
        if (file && category === "Statements")
          return tool === "Variable" || tool === "Array";
        return !file || category !== "Control";
      }),
    }))
    .filter((section) => section.tools.length);
}

export function uniqueName(index: Index, base: string) {
  const names = new Set([...index.nodes.values()].map((n) => named(n)));
  let candidate = base;
  for (let n = 2; names.has(candidate); n++) candidate = base + n;
  return candidate;
}

// The palette builds the same model the reader produces. Starting with an
// empty file needs no hidden source template or platform-specific runtime.
export function createBlock(
  tool: Tool,
  index: Index,
  variable = "value",
  cpp = false,
  members = false,
): Block {
  const fresh = (base: string) => uniqueName(index, base);
  switch (tool) {
    case "Main":
      return fn("main", true, cpp);
    case "Function":
      return fn(fresh("calculate"), false, cpp);
    case "Namespace":
      return block(
        "Namespace",
        "namespace ",
        name(fresh("helpers")),
        " ",
        group("file", "Contents", [], "braced"),
      );
    case "Class":
    case "Struct":
      return block(
        "Record",
        tool.toLowerCase() + " ",
        name(fresh("Data")),
        " ",
        group(
          "file",
          "Members",
          tool === "Class"
            ? [block("Source", field("Source", "public:", "code"))]
            : [],
          "braced",
        ),
        ";",
      );
    case "Include":
      return block(
        "Include",
        "#include ",
        field("Header", cpp ? "<iostream>" : "<stdio.h>"),
      );
    case "Define":
      return block(
        "Define",
        "#define ",
        name(fresh("LIMIT")),
        " ",
        field("Value", "10"),
      );
    case "Variable":
      if (members && !cpp)
        return block("Variable", type(), " ", name(fresh("value")), ";");
      return block(
        "Variable",
        type(),
        " ",
        name(fresh("value")),
        " = ",
        value(),
        ";",
      );
    case "Array":
      if (members && !cpp)
        return block(
          "Array",
          type(),
          " ",
          name(fresh("items")),
          "[",
          field("Size", "3"),
          "];",
        );
      return block(
        "Array",
        type(),
        " ",
        name(fresh("items")),
        "[",
        field("Size", ""),
        "] = ",
        value(list()),
        ";",
      );
    case "Assign":
      return block(
        "Assign",
        field("Target", variable),
        " ",
        operator("="),
        " ",
        value(),
        ";",
      );
    case "Change":
      return block("Change", field("Target", variable), operator("++"), ";");
    case "Call":
      return call("calculate", [], false);
    case "Print number":
      if (cpp) return output(variable === "0" ? number() : reference(variable));
      return block(
        "Print",
        field("Function", "printf"),
        "(",
        args([text("%d\n"), variable === "0" ? number() : reference(variable)]),
        ");",
      );
    case "Print text":
      if (cpp) return output(text());
      return block(
        "Print",
        field("Function", "puts"),
        "(",
        args([text()]),
        ");",
      );
    case "Read number":
      if (cpp)
        return block(
          "Stream",
          field("Stream", "std::cin"),
          " >> ",
          { ...args([reference(variable)]), separator: " >> " },
          ";",
        );
      return block(
        "Read",
        field("Function", "scanf"),
        "(",
        args([
          text("%d"),
          block("Unary", operator("&"), value(reference(variable))),
        ]),
        ");",
      );
    case "Return":
      return result();
    case "If":
    case "If / else":
      return block(
        "If",
        "if (",
        input("Condition", comparison()),
        ") ",
        body("Then"),
        ...(tool === "If / else" ? [" else ", body("Else")] : []),
      );
    case "While":
      return block(
        "While",
        "while (",
        input("Condition", number()),
        ") ",
        body(),
      );
    case "Do while":
      return block(
        "Do",
        "do ",
        body(),
        " while (",
        input("Condition", number()),
        ");",
      );
    case "For each":
      return block(
        "Range",
        "for (",
        field("Type", "const auto&", "type"),
        " ",
        name(fresh("item")),
        " : ",
        input("Range", reference(variable)),
        ") ",
        body(),
      );
    case "Repeat": {
      const counter = fresh("i");
      return block(
        "For",
        "for (",
        type(),
        " ",
        name(counter),
        " = ",
        input("From", number()),
        "; ",
        input("Condition", comparison(reference(counter), number("3"))),
        "; ",
        field("Step", "++", "operator"),
        name(counter),
        ") ",
        body(),
      );
    }
    case "Break":
      return block("Break", "break;");
    case "Continue":
      return block("Continue", "continue;");
    case "Number":
      return number("1");
    case "Text":
      return text();
    case "Reference":
      return reference(variable);
    case "Operation":
      return block(
        "Operation",
        "(",
        input("Left", number()),
        " ",
        operator("+"),
        " ",
        input("Right", number("1")),
        ")",
      );
    case "Compare":
      return comparison();
    case "Logic":
      return block(
        "Logic",
        "(",
        input("Left", number("1")),
        " ",
        operator("&&"),
        " ",
        input("Right", number("1")),
        ")",
      );
    case "Unary":
      return block("Unary", operator("!"), value());
    case "Function result":
      return call("calculate", [number()], true);
    case "List":
      return list();
    case "Lookup":
      return block(
        "Lookup",
        input("Array", reference(variable)),
        "[",
        input("Index", number()),
        "]",
      );
    case "Choose":
      return block(
        "Choose",
        "(",
        input("Condition", number("1")),
        " ? ",
        input("Yes", number("1")),
        " : ",
        input("No", number()),
        ")",
      );
    case "Comment":
      return block("Comment", field("Comment", "// Note", "code"));
    case "Expression":
      return block("Expression", field("Expression", "0", "code"));
    case "Source":
      return block("Source", field("Source", "/* Source */", "code"));
  }
}
