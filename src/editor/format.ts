import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNode, Tree } from "@lezer/common";
import type { Doc } from "../model.ts";
import { cellIndex, type Problem } from "../notebook.ts";
import { t } from "../i18n/translate.ts";

const output = new Set(["printf", "fprintf", "sprintf", "snprintf"]);
const input = new Set(["scanf", "fscanf", "sscanf"]);
const conversions = new Map(
  Object.entries({
    int: "%d",
    "unsigned int": "%u",
    long: "%ld",
    "unsigned long": "%lu",
    "long long": "%lld",
    "unsigned long long": "%llu",
    float: "%f",
    double: "%f",
    "long double": "%Lf",
    short: "%hd",
    "unsigned short": "%hu",
    "signed char": "%hhd",
    "unsigned char": "%hhu",
    char: "%c",
  }),
);

function explain(fn: string, message: string) {
  const read = input.has(fn);
  if (!read && !output.has(fn)) return;
  if (message.includes("more '%' conversions"))
    return read
      ? t(
          "An argument is missing. Match each conversion with a writable destination. Use %% for a literal percent sign.",
        )
      : t(
          "An argument is missing. Match each conversion with a value. Width and precision stars also consume arguments. Use %% for a literal percent sign.",
        );
  if (message.includes("data argument not used"))
    return t(
      "An extra argument has no matching conversion. Check the order and count. %% consumes no argument.",
    );
  if (message.includes("invalid conversion specifier"))
    return t(
      "Check the conversion after %. Use %% for a literal percent sign.",
    );
  const types = message.match(
    /format specifies type '([^']+)' but the argument has type '([^']+)'/,
  );
  if (!types) return;
  const [, expected, actual] = types;
  if (read && expected === actual + " *")
    return t(
      "{name} writes to a destination. Pass the address of a writable {type} variable with &, for example &value.",
      { name: fn, type: actual },
    );
  if (read && !actual.endsWith(" *"))
    return t(
      "Each input conversion needs a writable destination of the matching type. Check the variable type and whether its address is needed.",
    );
  const type = read ? actual.slice(0, -2) : actual;
  if (read && type === "char")
    return t(
      "Use %c for one character. For a string, pass a writable buffer and limit the width to leave room for the terminator.",
    );
  const spec = read && type === "double" ? "%lf" : conversions.get(type);
  if (spec)
    return [
      t("For {type} in {name}, consider {conversion}.", {
        type: actual,
        name: fn,
        conversion: spec,
      }),
      read
        ? type === "double" || type === "float"
          ? t("Use %f for float * and %lf for double *.")
          : t("Check the destination type.")
        : t("Check that this is the value you meant to print."),
    ].join(" ");
  return t(
    "Check the conversion and argument order. This {name} conversion expects {type}.",
    { name: fn, type: expected },
  );
}

// Only explain genuine format diagnostics. Resolve the enclosing library
// call, even on a line with both input and output or a multiline argument.
export function explainFormats(problems: Problem[], file: Doc, files: Doc[]) {
  const parsed = new Map<
    string,
    { tree: Tree; rows: string[]; offsets: number[] }
  >();
  return problems.map((p) => {
    if (!p.message.includes("-Wformat")) return p;
    const cell = file.cells && cellIndex(p.file);
    const source =
      cell === undefined
        ? files.find((f) => f.name === p.file)?.source
        : file.cells?.[cell]?.source;
    if (!source || source.length > 512 * 1024) return p;
    let data = parsed.get(p.file);
    if (!data) {
      const rows = source.split("\n"),
        offsets: number[] = [];
      let offset = 0;
      for (const row of rows) {
        offsets.push(offset);
        offset += row.length + 1;
      }
      data = { tree: cppLanguage.parser.parse(source), rows, offsets };
      parsed.set(p.file, data);
    }
    const row = data.rows[p.line - 1];
    if (!row) return p;
    // Clang reports 1-based byte columns. Lezer uses UTF-16 offsets.
    let bytes = 1,
      pos = data.offsets[p.line - 1];
    for (const ch of row) {
      if (bytes >= p.col) break;
      const cp = ch.codePointAt(0)!;
      bytes += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
      pos += ch.length;
    }
    let node: SyntaxNode | null = data.tree.resolveInner(pos, 1);
    while (node) {
      if (
        node.name === "CallExpression" &&
        node.firstChild?.name === "Identifier"
      ) {
        const fn = source.slice(node.firstChild.from, node.firstChild.to);
        const hint = explain(fn, p.message);
        if (hint) return { ...p, hint };
      }
      node = node.parent;
    }
    return p;
  });
}
