// Finds the formulas in a rendered page by GitHub's rules, which look at the
// text after Markdown has been applied: `\\` in a line has already become `\`,
// and emphasis has already been taken out. tests/markdown/math.md shows the
// cases, with the HTML that GitHub makes from them.

const inline = /(?<=^|[ \t\r\n(])(\$\$?)(?![\s$])(?:[^$\\]|\\[^])+\1(?!\w)/g;
const display = /\$\$(?:(?!\$\$)[^])+\$\$/g;

export type Piece = { text: string; math: boolean };

function split(text: string, formula: RegExp): Piece[] {
  const pieces: Piece[] = [];
  let end = 0;
  for (const match of text.matchAll(formula)) {
    if (match.index > end)
      pieces.push({ text: text.slice(end, match.index), math: false });
    pieces.push({ text: match[0], math: true });
    end = match.index + match[0].length;
  }
  if (end < text.length) pieces.push({ text: text.slice(end), math: false });
  return pieces;
}

/** Cuts text at its formulas, such as $x$, which keep their dollar signs. */
export const inlineMath = (text: string) => split(text, inline);

/** The same for a paragraph with only $$…$$ in it, or undefined for others. */
export function displayMath(text: string) {
  const pieces = split(text, display);
  return pieces.some(({ math }) => math) &&
    pieces.every((piece) => piece.math || !piece.text.trim())
    ? pieces
    : undefined;
}

/** A formula without its dollar signs. */
export const formulaSource = (text: string) =>
  text.replace(/^(\$\$?)([^]*)\1$/, "$2");

function nodes(pieces: Piece[], className: string) {
  return pieces.map(({ text, math }) => {
    if (!math) return document.createTextNode(text);
    const formula = document.createElement("span");
    formula.className = className;
    formula.textContent = text;
    return formula;
  });
}

// The text of a paragraph, or undefined if it holds more than text.
function paragraphText(paragraph: Element) {
  let text = "";
  for (const node of paragraph.childNodes) {
    if (node instanceof Text) {
      text += node.data;
      continue;
    }
    const element = node as Element;
    if (element.firstElementChild) return;
    // Markdown takes the subscripts of a_{1}_{2} for emphasis.
    if (element.matches("em")) text += `_${element.textContent}_`;
    else if (element.matches("strong, span")) text += element.textContent;
    else return;
  }
  // The end of a row, which Markdown has read as an escaped backslash.
  return text.replace(/\\\n/g, "\\\\\n");
}

/** Wraps each formula of a page in an element, which formulas.ts draws. */
export function markMath(root: DocumentFragment) {
  root.normalize();
  for (const paragraph of root.querySelectorAll("p")) {
    if (paragraph.closest("li, details")) continue;
    const text = paragraphText(paragraph);
    const pieces = text && displayMath(text);
    if (pieces) paragraph.replaceChildren(...nodes(pieces, "math-display"));
  }

  // $`x`$ keeps Markdown away from the formula.
  for (const code of root.querySelectorAll("code")) {
    const { previousSibling: before, nextSibling: after } = code;
    if (
      !(before instanceof Text && before.data.endsWith("$")) ||
      !(after instanceof Text && after.data.startsWith("$")) ||
      code.closest("a, pre")
    )
      continue;
    before.data = before.data.slice(0, -1);
    after.data = after.data.slice(1);
    code.replaceWith(
      ...nodes([{ text: `$${code.textContent}$`, math: true }], "math-inline"),
    );
  }

  const texts: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    const parent = text.parentElement;
    if (
      !text.data.includes("$") ||
      !parent?.closest("p, li, td, th, h1, h2, h3, h4, h5, h6") ||
      parent.closest(
        "a, b, i, em, pre, code, tt, .footnotes, .math-inline, .math-display",
      )
    )
      continue;
    text.replaceWith(...nodes(inlineMath(text.data), "math-inline"));
  }
}
