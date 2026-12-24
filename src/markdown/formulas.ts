import katex from "katex";
import "katex/dist/katex.min.css";
import css from "katex/dist/katex.min.css?inline";
import { dataUrl } from "./dataUrl.ts";
import { formulaSource } from "./math.ts";
import { t } from "../i18n/translate.ts";

// Draws formulas with KaTeX. Load this module only for a page with formulas.

// The import puts KaTeX's styles in the page, the only place where browsers
// accept its fonts. The formulas are in a shadow root, which needs a copy.
let styles: CSSStyleSheet | undefined;
export function formulaStyles() {
  if (styles) return styles;
  const rules = [...document.styleSheets]
    // Reading a sheet from another site, as a browser extension can add, fails.
    .filter((sheet) => !sheet.href || sheet.href.startsWith(location.origin))
    .map((sheet) => [...sheet.cssRules].map((rule) => rule.cssText))
    .find((texts) => texts.some((text) => text.startsWith(".katex ")));
  if (!rules) throw Error(t("The styles for formulas are missing."));
  styles = new CSSStyleSheet();
  styles.replaceSync(
    rules.filter((text) => !text.startsWith("@font-face")).join("\n"),
  );
  return styles;
}

export function drawFormulas(formulas: Iterable<Element>) {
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

/** KaTeX's styles with its fonts inside, for a page that stands on its own. */
export async function standaloneFormulaStyles() {
  const address = /url\(["']?([^"')]+)["']?\)/g;
  const fonts = new Map<string, string>();
  await Promise.all(
    [...css.matchAll(address)].map(async ([, font]) => {
      try {
        fonts.set(font, await dataUrl(font));
      } catch {
        // Offline, only the fonts that a preview has used are there. Those are
        // the ones this page needs too.
      }
    }),
  );
  return css.replace(address, (_, font) => `url("${fonts.get(font) ?? font}")`);
}
