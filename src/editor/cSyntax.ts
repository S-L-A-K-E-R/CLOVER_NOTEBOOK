import { cppLanguage } from "@codemirror/lang-cpp";

// The parser of the editor is made for C++ and loses its way at a few forms of
// C, most of them from C23. They are replaced by others of exactly the same
// length, only for parsing, so every position still fits the real source.
const notCode =
  /\/\/.*|\/\*[^]*?\*\/|"(?:\\.|[^"\\\n])*"|(?<!\w)(?:u8|[uUL])?'(?:\\.|[^'\\\n])*'/g;
// Each type becomes one name, because the tools read the type at its place.
const withArgument =
  /\b(?:(?<type>typeof|typeof_unqual|__typeof__|__typeof|(?:(?:un)?signed\s+)?_BitInt)|(?<align>_Alignas|alignas)|_Generic)\s*\(/g;
const attributeOfTypedef = /\[\[(?:[^[\]]|\[[^[\]]*\])*\]\]\s*typedef\b/g;
// In C23 a label can stand before "}" and before a declaration.
const label =
  /(?<=[;{}:]\s*)(?:case\b[^:;{}?]+|[A-Za-z_]\w*)\s*:\s(?=\s*(?:\}|(?!(?:return|goto|else|case|sizeof|do)\b)(?:[A-Za-z_]\w*[\s*]+)+[A-Za-z_]\w*\s*[=;,[]))/g;

/** The place after the ")" that closes the "(" at `open`, or -1. */
function afterClosing(code: string, open: number) {
  let depth = 0;
  for (let at = open; at < code.length; at++) {
    if (code[at] === "(") depth++;
    if (code[at] === ")" && !--depth) return at + 1;
  }
  return -1;
}

type Change = [at: number, text: string];

function changed(source: string, changes: Change[]) {
  let result = "",
    kept = 0;
  for (const [at, text] of changes) {
    result += source.slice(kept, at) + text;
    kept = at + text.length;
  }
  return result + source.slice(kept);
}

export function readableC(source: string) {
  // Texts and comments could hold brackets or words that look like code.
  let code = source.replace(notCode, (text) =>
    /^\/[/*]/.test(text)
      ? text.replace(/[^\n]/g, " ")
      : text.replace(/[^"']/g, "_"),
  );
  let result = source;
  function change(changes: Change[]) {
    code = changed(code, changes);
    result = changed(result, changes);
  }

  const words: Change[] = [];
  let from = 0;
  for (const match of code.matchAll(withArgument)) {
    // Already part of the one before, as in typeof(typeof(x)).
    if (match.index < from) continue;
    const end = afterClosing(code, match.index + match[0].length - 1);
    if (end < 0) continue;
    from = end;
    const { type, align } = match.groups!;
    const length = end - match.index;
    words.push([
      match.index,
      type
        ? type.replace(/\s/g, "_").padEnd(length, "_")
        : (align ? "register" : "_Generic").padEnd(length),
    ]);
  }
  change(words);
  change(
    [...code.matchAll(attributeOfTypedef)].map(({ index, 0: text }) => [
      index,
      "typedef".padEnd(text.length),
    ]),
  );
  change(
    [...code.matchAll(label)].map(({ index, 0: text }) => [
      index + text.length - 1,
      ";",
    ]),
  );
  return result;
}

export const parseC = (source: string) =>
  cppLanguage.parser.parse(readableC(source));
