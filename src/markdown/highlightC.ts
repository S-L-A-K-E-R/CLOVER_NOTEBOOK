import { cppLanguage } from "@codemirror/lang-cpp";
import type { SyntaxNodeRef } from "@lezer/common";

// Colors C the way GitHub does. Its rules are peculiar (goto and true keep the
// text color, characters look like numbers), so this follows them one by one
// instead of using the editor's highlighter.

/** Receives code from the start to the end, with "" for the text color. */
export type Emit = (text: string, classes: string) => void;

const constant = /^[A-Z][A-Z\d_]*$/;
const keywords = new Set(
  "break case const continue default do else enum extern for if inline return sizeof static struct switch typedef union volatile while".split(
    " ",
  ),
);
const loose =
  /[A-Za-z_]\w*|\d[\w.]*|->|\+\+|--|&&|\|\||<<=?|>>=?|[-+*/%&|^=!<>]=|[-+*&=<>]/g;
const coloredOperators = new Set(
  "- -- -= -> = != * & && + ++ += < == > ||".split(" "),
);

// The parser leaves operators, and the condition of an #if, as plain text.
function emitLoose(text: string, emit: Emit, names: boolean) {
  let end = 0;
  for (const match of text.matchAll(loose)) {
    const [word] = match;
    const colored = /\w/.test(word)
      ? names && (constant.test(word) || /^\d/.test(word))
      : coloredOperators.has(word);
    if (!colored) continue;
    emit(text.slice(end, match.index), "");
    emit(word, "pl-c1");
    end = match.index + word.length;
  }
  emit(text.slice(end), "");
}

const functionNames = new Set(["CallExpression", "FunctionDeclarator"]);

function classOf({ name, node }: SyntaxNodeRef, text: string) {
  const parent = node.parent?.name ?? "";
  // The name comes first in f(x), and last in a->f(x).
  const isFunction =
    functionNames.has(parent) ||
    (parent === "FieldExpression" &&
      name === "FieldIdentifier" &&
      node.parent?.parent?.name === "CallExpression" &&
      node.parent.parent.firstChild?.from === node.parent.from);
  switch (name) {
    case "LineComment":
    case "BlockComment":
      // To GitHub, a comment after the value of a #define is part of the value.
      return node.prevSibling?.name === "PreprocArg" ? "" : "pl-c";
    case "String":
    case "SystemLibString":
      return "pl-s";
    case "Number":
    case "CharLiteral":
    case "NULL":
      return "pl-c1";
    case "StatementIdentifier":
      return "pl-ent";
    case "FieldIdentifier":
      return isFunction ? "pl-en" : "pl-c1";
    case "Identifier":
      if (parent === "PreprocDirective")
        return node.nextSibling?.name === "(" ? "pl-en" : macroClass(text);
      if (isFunction) return "pl-en";
      return constant.test(text) ? "pl-c1" : "";
    default:
      if (coloredOperators.has(text)) return "pl-c1";
      return keywords.has(name) || name.startsWith("#") ? "pl-k" : "";
  }
}
const macroClass = (text: string) => (constant.test(text) ? "pl-c1" : "");

const whole = new Set(["String", "CharLiteral", "SystemLibString"]);

export function highlightC(code: string, emit: Emit) {
  let end = 0;
  const gap = (to: number) => {
    if (to > end) emitLoose(code.slice(end, to), emit, false);
    end = Math.max(end, to);
  };
  const add = (to: number, classes: string) => {
    if (to > end) emit(code.slice(end, to), classes);
    end = Math.max(end, to);
  };
  // The parser is made for C++ and takes ~x for a destructor. A minus has the
  // same place in C, and the text still comes from the original.
  cppLanguage.parser.parse(code.replaceAll("~", "-")).iterate({
    enter(ref) {
      const { name, from, to, node } = ref;
      if (from < end || from === to) return;
      if (name === "PreprocDirectiveName") {
        gap(from);
        add(to, "pl-k");
        return false;
      }
      if (name === "PreprocArg") {
        gap(from);
        const directive = node.parent?.firstChild;
        const kind = directive ? code.slice(directive.from, directive.to) : "";
        // The value of a #define keeps the text color, conditions do not.
        if (/^#\s*(if|elif)/.test(kind))
          emitLoose(code.slice(from, to), emit, true);
        else emit(code.slice(from, to), "");
        end = to;
        return false;
      }
      if (node.firstChild && !whole.has(name)) return;
      gap(from);
      add(to, classOf(ref, code.slice(from, to)));
      return false;
    },
  });
  gap(code.length);
}
