import { cell, newDoc, type Cell, type Doc, type Kind } from "../model.ts";

export type TutorialKind = "notebook" | "program";

export const tutorialNames: Record<TutorialKind, string> = {
  notebook: "getting-started.ccnb",
  program: "getting-started.c",
};

// The notebook tutorial is written as one Markdown file, which is easier to read and edit
// than a notebook. A block that starts with ```c cell or ```c declarations
// becomes a cell that runs. Any other block stays in the notes, and each heading
// starts new notes, so that chapters can be folded.
export function readTutorial(markdown: string): Cell[] {
  const cells: Cell[] = [];
  let lines: string[] = [];
  let kind: Kind = "markdown";
  let inExample = false;
  const finish = (next: Kind) => {
    const source = lines.join("\n").trim();
    if (source) cells.push(cell(kind, source));
    lines = [];
    kind = next;
  };
  for (const line of markdown.split(/\r?\n/)) {
    const runs = line.match(/^```c (cell|declarations)$/);
    if (runs) finish(runs[1] === "cell" ? "code" : "declarations");
    else if (kind !== "markdown" && line === "```") finish("markdown");
    else {
      if (kind === "markdown") {
        if (line.startsWith("```")) inExample = !inExample;
        else if (!inExample && /^#+ /.test(line)) finish("markdown");
      }
      lines.push(line);
    }
  }
  finish("markdown");
  return cells;
}

export const newTutorial = (kind: TutorialKind, text: string): Doc =>
  kind === "notebook"
    ? { ...newDoc(tutorialNames.notebook), cells: readTutorial(text) }
    : newDoc(tutorialNames.program, text);

/**
 * A translation has only the text. A line with just an @ stands for the next
 * block of code of the original, so that the code exists once.
 */
export function withCode(original: string, translation: string) {
  const blocks = original.match(/^```[^\n]*\n[\s\S]*?\n```$/gm) ?? [];
  let next = 0;
  return translation.replace(/^@$/gm, () => blocks[next++]);
}

/**
 * The program with its comments translated. The translation has only their
 * texts, in the same order and with a line with just an @ between them.
 */
export function withComments(program: string, translation: string) {
  const texts = translation.trim().split(/\s*^@$\s*/m);
  let next = 0;
  return program.replace(/^( *)\/\*\n[^]*?\*\/$/gm, (_, indent: string) => {
    const lines = texts[next++].split("\n");
    const text = lines.map((line) => line && `${indent}  ${line}`).join("\n");
    return `${indent}/*\n${text}\n${indent}*/`;
  });
}
