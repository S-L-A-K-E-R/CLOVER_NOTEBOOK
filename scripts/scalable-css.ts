import type { Plugin, Rule } from "postcss";

// Matches a quoted string, a url(), or a length in px that is not part of a
// longer word.
const token =
  /"[^"]*"|'[^']*'|url\([^)]*\)|(?<![\w.#-])(-?(?:\d+\.?\d*|\.\d+))px\b/gi;

/** Turns px into rem, except lengths smaller than `smallest`. */
export function pxToRem(value: string, smallest = 0) {
  return value.replace(token, (match, pixels?: string) =>
    pixels === undefined || Math.abs(Number(pixels)) < smallest
      ? match
      : `${Number(pixels) / 16}rem`,
  );
}

/**
 * Lets the stylesheets use px while the whole interface follows the root font
 * size, which src/ui/scale.css sets. Container queries scale with their
 * contents. Media queries keep px because rem ignores the root size there.
 */
export function scalableCss(): Plugin {
  return {
    postcssPlugin: "scalable-css",
    Declaration(declaration) {
      const { parent, prop, value } = declaration;
      if (!value.includes("px")) return;
      // This is the size every rem refers to.
      if (prop === "font-size" && (parent as Rule).selector === "html") return;
      // Borders and other hairlines stay sharp. Letter spacing must follow
      // its text.
      declaration.value = pxToRem(value, prop === "letter-spacing" ? 0 : 2);
    },
    AtRule: {
      container(rule) {
        rule.params = pxToRem(rule.params);
      },
    },
  };
}
