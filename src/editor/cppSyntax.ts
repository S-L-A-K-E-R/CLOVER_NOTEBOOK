import { cppLanguage } from "@codemirror/lang-cpp";

// The parser of the editor doesn't know a few forms of modern C++ and loses its
// way at them. They are replaced by older ones of exactly the same length, only
// for parsing, so every position still fits the real source.
const forms =
  /(?<skip>\/\/.*|\/\*[^]*?\*\/|\bR"([^()\\\s]*)\([^]*?\)\2"|"(?:\\.|[^"\\\n])*"|(?<!\w)'(?:\\.|[^'\\\n])*')|(?<list>(?<=[\w>*&)\]]\s*)>\s*(?!(?:const|noexcept|override|final|mutable|try|requires)\b)[A-Za-z_]\w*\s*\{)|(?<generic>(?<=\])\s*<[^<>;{}]*>(?=\s*[({]))|(?<now>(?<=\bif\s*)!?\s*consteval\b)|(?<template>(?<=\.|->|::)\s*template\b)|(?<member>->\*)|\b(?<word>and|or|not)\b/g;
const words: Record<string, string> = { and: "&& ", or: "||", not: "!  " };

function closing(source: string, from: number) {
  let depth = 0;
  const marks =
    /\/\/.*|\/\*[^]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[{};]/g;
  marks.lastIndex = from;
  for (let mark; (mark = marks.exec(source));) {
    if (mark[0] === "{") depth++;
    if (mark[0] === "}" && !--depth) return mark.index;
    // A list has no statements: this is the body of something else.
    if (mark[0] === ";" && depth === 1) return -1;
  }
  return -1;
}

export function readableCpp(source: string) {
  const ends = new Map<number, string>();
  const result = source.replace(forms, (match: string, ...rest) => {
    const groups = rest.at(-1) as Record<string, string | undefined>;
    const at = rest.at(-3) as number;
    if (groups.skip !== undefined) return match;
    if (groups.word) return words[groups.word];
    if (groups.member) return "+  ";
    if (groups.now) return "(1)".padEnd(match.length);
    if (groups.generic || groups.template) return " ".repeat(match.length);
    // "array<int, 3> list{1, 2}" becomes "array<int, 3> list(1, 2)".
    const open = at + match.length - 1;
    const end = closing(source, open);
    if (end < 0) return match;
    const empty = !source.slice(open + 1, end).trim();
    ends.set(end, empty ? "0" : ")");
    return match.slice(0, -1) + (empty ? "=" : "(");
  });
  if (!ends.size) return result;
  let whole = "",
    from = 0;
  for (const [at, mark] of [...ends].sort(([a], [b]) => a - b)) {
    whole += result.slice(from, at) + mark;
    from = at + 1;
  }
  return whole + result.slice(from);
}

export const parseCpp = (source: string) =>
  cppLanguage.parser.parse(readableCpp(source));
