import type { Cell } from "./model.ts";

// Statement cells share one function scope. File-scope cells precede main.
// Preserve line numbers when lifting single-line includes to file scope.
export function notebookSource(cells: Cell[], through = cells.length - 1) {
  const prologue = [
    "#include <stdio.h>",
    '__attribute__((import_module("clover"), import_name("cell"))) void clover_cell(int);',
  ];
  const body = ["int main(int argc, char **argv) {", "(void)argc; (void)argv;"];
  for (const [i, c] of cells.entries()) {
    if (i > through || c.kind === "markdown") continue;
    const line = (n: number) => `#line ${n} "cell-${i + 1}.c"`;
    if (c.kind === "declarations") {
      prologue.push(line(1), c.source);
      continue;
    }
    const source = c.source.split("\n").map((s, j) => {
      if (!/^\s*#\s*include\s*[<"]/.test(s)) return s;
      prologue.push(line(j + 1), s);
      return "";
    });
    body.push(`fflush(NULL); clover_cell(${i});`, line(1), ...source);
  }
  return [...prologue, ...body, "return 0;", "}", ""].join("\n");
}
export type Problem = {
  file: string;
  line: number;
  col: number;
  severity: "warning" | "error" | "note";
  message: string;
};
export function diagnostics(raw: string) {
  const text = raw
    .replace(/\x1b\[[\d;]*m/g, "")
    .split(/\r?\n/)
    .filter((s) => s.trim() && !/^\s*(>|done\.?$)/.test(s))
    .join("\n");
  const problems: Problem[] = [];
  for (const s of text.split("\n")) {
    const match = s.match(
      /^(.+?):(\d+):(\d+): (?:fatal )?(error|warning|note): (.*)$/,
    );
    if (match)
      problems.push({
        file: match[1],
        line: +match[2],
        col: +match[3],
        severity: match[4] as Problem["severity"],
        message: match[5],
      });
    else if (/^(?:wasm-ld: )?error: /i.test(s) && !s.includes("process exited"))
      problems.push({
        file: "",
        line: 0,
        col: 0,
        severity: "error",
        message: s,
      });
  }
  return { text, problems };
}
