import { serialize, type Cell, type Doc } from "../model.ts";

// The two texts to compare when someone wants to see what changed in a file.

// A notebook as Markdown. It reads much better than the JSON of the file, and
// leaves out the outputs, which are not committed either.
const cellText = ({ kind, source }: Cell, language: string) =>
  kind === "markdown"
    ? source
    : `\`\`\`${language} ${kind === "code" ? "cell" : kind}\n${source}\n\`\`\``;
export const notebookText = ({ cells = [], language }: Doc) =>
  cells
    .map((cell) => cellText(cell, language === "c++" ? "cpp" : "c"))
    .join("\n\n") + "\n";

const plainText = (doc: Doc) =>
  doc.cells ? serialize(doc, false) : doc.source;

// `before` is null for a new file. Returns null in its place then.
export function comparedTexts(before: Doc | null, after: Doc) {
  // A damaged notebook has no cells, and only the text of both files compares.
  const write =
    after.cells && (!before || before.cells)
      ? (doc: Doc) => notebookText(doc)
      : plainText;
  return { before: before && write(before), after: write(after) };
}
