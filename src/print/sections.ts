import { languageOf as programLanguage } from "../language.ts";
import type { Doc } from "../model.ts";
import { basename } from "../paths.ts";
import { msg, t } from "../i18n/translate.ts";

// What a file puts on paper: its lines, in blocks. A notebook has one block for
// each cell and each output, and other files have a single one.

export type Block = {
  kind: "code" | "note" | "output";
  label?: string;
  lines: string[];
  // As written after ``` in Markdown. Empty for plain text.
  language: string;
};
export type Section = {
  name: string;
  blocks: Block[];
  // Without labels and outputs.
  lineCount: number;
};

export const isPrintable = (file: Doc) => !file.bytes;

const languageNames: Record<string, string> = {
  makefile: "make",
  gnumakefile: "make",
  "cmakelists.txt": "cmake",
  dockerfile: "dockerfile",
  ".clang-format": "yaml",
  ".editorconfig": "ini",
};
export function languageOf(path: string) {
  const name = basename(path).toLowerCase();
  if (Object.hasOwn(languageNames, name)) return languageNames[name];
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1);
}

// Tabs become spaces, because a tab stop would move with the line numbers.
// Characters that have no shape get the symbol that stands for them.
export function printableLines(text: string, tabSize: number) {
  const lines = text.split("\n");
  if (lines.length > 1 && !lines.at(-1)) lines.pop();
  return lines.map((line) => {
    if (/^[ -~]*$/.test(line)) return line;
    let column = 0;
    let result = "";
    for (const character of line) {
      if (character === "\t") {
        const spaces = tabSize - (column % tabSize);
        result += " ".repeat(spaces);
        column += spaces;
        continue;
      }
      const code = character.codePointAt(0)!;
      result +=
        code < 32
          ? String.fromCharCode(0x2400 + code)
          : unprintable.test(character)
            ? "\ufffd"
            : character;
      column += characterWidth(character);
    }
    return result;
  });
}

// Also half of a character that is missing its other half.
const unprintable = /[\x7f-\x9f\u2028\u2029\ufffe\uffff\p{Cs}]/u;
const invisible = /[\p{M}\p{Cf}]/u;
const wide =
  /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Emoji_Presentation}|[\u{20000}-\u{3fffd}]/u;
/** How many columns a character takes in a code font. */
export function characterWidth(character: string) {
  if (character < "\u0300") return 1;
  return invisible.test(character) ? 0 : wide.test(character) ? 2 : 1;
}

const empty: Block = {
  kind: "note",
  label: msg("Empty file"),
  lines: [],
  language: "",
};

export function readSection(file: Doc, tabSize: number): Section {
  const read = (text: string) => printableLines(text, tabSize);
  if (!file.cells) {
    const lines = file.source ? read(file.source) : [];
    return {
      name: file.name,
      blocks: lines.length
        ? [{ kind: "code", lines, language: languageOf(file.name) }]
        : [empty],
      lineCount: lines.length,
    };
  }
  const blocks: Block[] = [];
  let lineCount = 0;
  file.cells.forEach(({ kind, source, output }, i) => {
    const lines = source ? read(source) : [];
    lineCount += lines.length;
    if (kind === "markdown") {
      if (lines.length) blocks.push({ kind: "note", lines, language: "" });
    } else
      blocks.push({
        kind: "code",
        label:
          kind === "declarations"
            ? t("Declarations {number}", { number: i + 1 })
            : t("Cell {number}", { number: i + 1 }),
        lines,
        language: programLanguage(file) === "c++" ? "cpp" : "c",
      });
    if (!output) return;
    const results = output.text ? read(output.text) : [];
    for (const { title } of output.charts ?? [])
      results.push(`[${title ? t("Chart: {title}", { title }) : t("Chart")}]`);
    for (const { title } of output.pictures ?? [])
      results.push(
        `[${title ? t("Picture: {title}", { title }) : t("Picture")}]`,
      );
    if (results.length)
      blocks.push({
        kind: "output",
        label: t("Output"),
        lines: results.flatMap((line) => line.split("\n")),
        language: "",
      });
  });
  return {
    name: file.name,
    blocks: blocks.length ? blocks : [empty],
    lineCount,
  };
}
