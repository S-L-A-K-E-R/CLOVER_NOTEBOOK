import katex from "katex";
import "katex/dist/katex.min.css";
import { formulaSource } from "./math.ts";

// Draws formulas with KaTeX. Load this module only for a page with formulas.

// The import puts KaTeX's styles in the page, the only place where browsers
// accept its fonts. The formulas are in a shadow root, which needs a copy.
let styles: CSSStyleSheet | undefined;
function katexStyles() {
  if (styles) return styles;
  const rules = [...document.styleSheets]
    // Reading a sheet from another site, as a browser extension can add, fails.
    .filter((sheet) => !sheet.href || sheet.href.startsWith(location.origin))
    .map((sheet) => [...sheet.cssRules].map((rule) => rule.cssText))
    .find((texts) => texts.some((text) => text.startsWith(".katex ")));
  if (!rules) throw Error("The styles for formulas are missing.");
  styles = new CSSStyleSheet();
  styles.replaceSync(
    rules.filter((text) => !text.startsWith("@font-face")).join("\n"),
  );
  return styles;
}

export function drawFormulas(root: ShadowRoot, formulas: Iterable<Element>) {
  root.adoptedStyleSheets = [katexStyles()];
  for (const formula of formulas) {
    // Drawn apart, so that a formula with a mistake keeps its text.
    const drawn = document.createElement("span");
    try {
      katex.render(formulaSource(formula.textContent), drawn, {
        displayMode: formula.classList.contains("math-display"),
        // The file can be anyone's: no links, images, styles or huge boxes.
        trust: false,
        maxSize: 100,
        strict: "ignore",
      });
      formula.replaceChildren(...drawn.childNodes);
    } catch (error) {
      formula.classList.add("failed");
      formula.setAttribute(
        "title",
        error instanceof Error
          ? error.message.replace(/^KaTeX parse error: /, "")
          : String(error),
      );
    }
  }
}
