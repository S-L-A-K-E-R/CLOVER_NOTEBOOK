import { cell, newDoc, type Cell, type Doc, type Kind } from "../model.ts";

export const tutorialName = "getting-started.ccnb";

// The tutorial is written as one Markdown file, which is easier to read and edit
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

export const newTutorial = (name: string, markdown: string): Doc => ({
  ...newDoc(name),
  cells: readTutorial(markdown),
});

/**
 * A translation has only the text. A line with just an @ stands for the next
 * block of code of the original, so that the code exists once.
 */
export function withCode(original: string, translation: string) {
  const blocks = original.match(/^```[^\n]*\n[\s\S]*?\n```$/gm) ?? [];
  let next = 0;
  return translation.replace(/^@$/gm, () => blocks[next++]);
}
