import { formatNumber, t } from "./i18n/translate.ts";
// Reads JSON for the tree view. JSON.parse would drop what a C programmer needs
// to see: it rounds large integers, reorders numeric keys, keeps only the last
// duplicate key and does not say where each value is in the file.

export type JsonNode = {
  type: "object" | "array" | "string" | "number" | "boolean" | "null";
  // Exactly as written in the file, so a string keeps its quotes and escapes.
  text: string;
  key?: string;
  // Where the value starts in the file.
  offset: number;
  children?: JsonNode[];
};
export type JsonResult =
  | { root: JsonNode }
  | { error: string; line: number; col: number }
  | { tooLarge: string };

export const maxValues = 300_000;
export const maxDepth = 500;

class SyntaxProblem extends Error {
  offset: number;
  constructor(message: string, offset: number) {
    super(message);
    this.offset = offset;
  }
}
class TooLarge extends Error {}

const words = { true: "boolean", false: "boolean", null: "null" } as const;

class Parser {
  source: string;
  at = 0;
  values = 0;
  constructor(source: string) {
    this.source = source;
  }

  fail(message: string, offset = this.at): never {
    throw new SyntaxProblem(message, offset);
  }

  // Moves to the next token and returns its first character.
  next() {
    while (" \n\r\t".includes(this.source[this.at] || "end")) this.at++;
    const char = this.source[this.at];
    const pair = this.source.slice(this.at, this.at + 2);
    if (pair === "//" || pair === "/*")
      this.fail(t("JSON does not allow comments"));
    return char;
  }

  document() {
    if (this.next() === undefined) this.fail(t("The file is empty"));
    const root = this.value(0);
    if (this.next() !== undefined)
      this.fail(t("Unexpected text after the end of the JSON value"));
    return root;
  }

  value(depth: number, key?: string): JsonNode {
    if (++this.values > maxValues)
      throw new TooLarge(
        t("It has more than {limit} values.", {
          limit: formatNumber(maxValues),
        }),
      );
    if (depth > maxDepth)
      throw new TooLarge(
        t("It is nested more than {maxDepth} levels deep.", { maxDepth }),
      );
    const char = this.next();
    const offset = this.at;
    if (char === "{" || char === "[") {
      const type = char === "{" ? "object" : "array";
      const children = this.items(type, depth);
      return { type, text: "", key, offset, children };
    }
    if (char === '"')
      return { type: "string", text: this.string(), key, offset };
    if (char === "'") this.fail(t("Use double quotes around text"));
    if (char === undefined) this.fail(t("A value is missing at the end"));

    const word = /[-+.\w]*/y;
    word.lastIndex = offset;
    const text = word.exec(this.source)![0];
    this.at += text.length;
    if (Object.hasOwn(words, text))
      return { type: words[text as keyof typeof words], text, key, offset };
    if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/.test(text))
      return { type: "number", text, key, offset };
    if (/^[-+.]?\d/.test(text))
      this.fail(
        t("“{text}” is not a valid JSON number", { text: shorten(text) }),
        offset,
      );
    this.fail(
      text
        ? t("“{text}” is not a JSON value. Put text in double quotes", {
            text: shorten(text),
          })
        : t("Expected a value but found “{char}”", { char }),
      offset,
    );
  }

  items(type: "object" | "array", depth: number) {
    const end = type === "object" ? "}" : "]";
    const children: JsonNode[] = [];
    this.at++;
    if (this.next() === end) {
      this.at++;
      return children;
    }
    while (true) {
      let key: string | undefined;
      if (type === "object") {
        if (this.next() !== '"')
          this.fail(t("Expected a name in double quotes"));
        key = this.string();
        if (this.next() !== ":") this.fail(t("Expected “:” after the name"));
        this.at++;
      }
      children.push(this.value(depth + 1, key));
      const char = this.next();
      if (char === end) {
        this.at++;
        return children;
      }
      if (char !== ",") this.fail(t("Expected “,” or “{end}”", { end }));
      const comma = this.at++;
      if (this.next() === end)
        this.fail(t("Remove the comma before “{end}”", { end }), comma);
    }
  }

  // A loop instead of one regular expression, which can overflow its stack on
  // a file that holds megabytes of text in one string.
  string() {
    const { source } = this;
    const start = this.at++;
    while (this.at < source.length) {
      const char = source[this.at];
      if (char === '"') return source.slice(start, ++this.at);
      if (char === "\n") break;
      if (char < " ")
        this.fail(
          t("Write tabs and control characters as escapes, such as \\t"),
        );
      if (char === "\\") {
        const escape = /\\(?:["\\/bfnrt]|u[\da-fA-F]{4})/y;
        escape.lastIndex = this.at;
        const match = escape.exec(source);
        if (!match) this.fail(t("This \\ does not start a valid escape"));
        this.at += match[0].length;
      } else this.at++;
    }
    this.fail(t("This text has no closing quote"), start);
  }
}

const shorten = (text: string) =>
  text.length > 30 ? text.slice(0, 30) + "…" : text;

export function position(source: string, offset: number) {
  const before = source.slice(0, offset);
  return {
    line: before.split("\n").length,
    col: offset - before.lastIndexOf("\n"),
  };
}

export function parseJson(source: string): JsonResult {
  try {
    return { root: new Parser(source).document() };
  } catch (error) {
    if (error instanceof TooLarge) return { tooLarge: error.message };
    if (error instanceof SyntaxProblem)
      return { error: error.message, ...position(source, error.offset) };
    throw error;
  }
}

export type JsonRow = {
  node: JsonNode;
  // Child positions from the root, such as "/0/2". Unlike names, they are
  // unique even when an object repeats a key.
  path: string;
  depth: number;
  // Position among its siblings, from 0, and how many there are.
  index: number;
  siblings: number;
  inArray: boolean;
};

export function visibleRows(root: JsonNode, open: ReadonlySet<string>) {
  const rows: JsonRow[] = [];
  function add(row: JsonRow) {
    rows.push(row);
    const { node, path, depth } = row;
    if (!node.children || !open.has(path)) return;
    const siblings = node.children.length;
    const inArray = node.type === "array";
    node.children.forEach((child, index) =>
      add({
        node: child,
        path: `${path}/${index}`,
        depth: depth + 1,
        index,
        siblings,
        inArray,
      }),
    );
  }
  add({
    node: root,
    path: "",
    depth: 0,
    index: 0,
    siblings: 1,
    inArray: false,
  });
  return rows;
}

// Every object and array that has something inside, outermost first. Stops
// before opening one would show more than `limit` rows, but always opens the
// root.
export function openPaths(root: JsonNode, limit = Infinity) {
  const open = new Set<string>();
  let rows = 1;
  let level: [string, JsonNode][] = [["", root]];
  while (level.length) {
    const next: [string, JsonNode][] = [];
    for (const [path, { children }] of level) {
      if (!children?.length) continue;
      rows += children.length;
      if (rows > limit && open.size) return open;
      open.add(path);
      children.forEach((child, i) => next.push([`${path}/${i}`, child]));
    }
    level = next;
  }
  return open;
}
