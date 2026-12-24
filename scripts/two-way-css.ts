import type { Declaration, Plugin } from "postcss";

const sides: Record<string, string> = {
  left: "inset-inline-start",
  right: "inset-inline-end",
  "margin-left": "margin-inline-start",
  "margin-right": "margin-inline-end",
  "padding-left": "padding-inline-start",
  "padding-right": "padding-inline-end",
  "border-left": "border-inline-start",
  "border-right": "border-inline-end",
  "border-left-width": "border-inline-start-width",
  "border-right-width": "border-inline-end-width",
  "border-left-color": "border-inline-start-color",
  "border-right-color": "border-inline-end-color",
  "border-left-style": "border-inline-start-style",
  "border-right-style": "border-inline-end-style",
  "scroll-margin-left": "scroll-margin-inline-start",
  "scroll-margin-right": "scroll-margin-inline-end",
  "scroll-padding-left": "scroll-padding-inline-start",
  "scroll-padding-right": "scroll-padding-inline-end",
  "border-top-left-radius": "border-start-start-radius",
  "border-top-right-radius": "border-start-end-radius",
  "border-bottom-right-radius": "border-end-end-radius",
  "border-bottom-left-radius": "border-end-start-radius",
};
const corners = [
  "border-start-start-radius",
  "border-start-end-radius",
  "border-end-end-radius",
  "border-end-start-radius",
];
const fourSides = new Set([
  "margin",
  "padding",
  "inset",
  "border-width",
  "scroll-margin",
  "scroll-padding",
]);

/** Splits "0 calc(1px + 2px) 0 3px" at the spaces outside brackets. */
function parts(value: string) {
  return (
    value.match(/(?:[^\s()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g) ?? []
  );
}

function split(declaration: Declaration, names: string[], values: string[]) {
  names.forEach((prop, i) =>
    declaration.cloneBefore({ prop, value: values[i] }),
  );
  declaration.remove();
}

/**
 * Lets the stylesheets say left and right while the interface turns around for
 * languages such as Arabic, by writing "start" and "end" instead. An element
 * with `direction: ltr`, such as code, keeps its sides in every language.
 * A rule that must not turn around starts with the comment "same in every
 * direction".
 */
export function twoWayCss(): Plugin {
  return {
    postcssPlugin: "two-way-css",
    Once(root, { result }) {
      if (result.opts.from?.includes("node_modules")) return;
      root.walkDecls((declaration) => {
        const { prop, value, parent } = declaration;
        const first = parent && "first" in parent ? parent.first : undefined;
        if (
          first?.type === "comment" &&
          first.text.startsWith("same in every direction")
        )
          return;
        if (prop in sides) declaration.prop = sides[prop];
        else if (prop === "text-align" || prop === "float" || prop === "clear")
          declaration.value = value.replace(/^(left|right)\b/, (side) =>
            prop === "text-align"
              ? { left: "start", right: "end" }[side]!
              : { left: "inline-start", right: "inline-end" }[side]!,
          );
        else if (fourSides.has(prop)) {
          const [top, right, bottom, left]: (string | undefined)[] = parts(value);
          if (left === undefined || left === right) return;
          const [kind, rest] = prop.startsWith("border")
            ? ["border", "-width"]
            : [prop, ""];
          split(
            declaration,
            [`${kind}-block${rest}`, `${kind}-inline${rest}`],
            [`${top} ${bottom}`, `${left} ${right}`],
          );
        } else if (prop === "border-radius" && !value.includes("/")) {
          const [a = "0", b = a, c = a, d = b] = parts(value);
          if (a !== b || c !== d) split(declaration, corners, [a, b, c, d]);
        }
      });
    },
  };
}
