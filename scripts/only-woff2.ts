import type { Plugin } from "postcss";

/**
 * Drops the older formats of KaTeX's fonts, which no browser that runs Clover
 * needs. They would add 40 files to the build.
 */
export function onlyWoff2(): Plugin {
  return {
    postcssPlugin: "only-woff2",
    AtRule: {
      "font-face"(rule) {
        rule.walkDecls("src", (declaration) => {
          const sources = declaration.value.split(/,\s*/);
          const woff2 = sources.filter((source) => /\.woff2\b/.test(source));
          if (woff2.length && woff2.length < sources.length)
            declaration.value = woff2.join(", ");
        });
      },
    },
  };
}
