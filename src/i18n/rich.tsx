import { Fragment, type ReactNode } from "react";
import { fill, lookUp, type Values } from "./translate";

// Tags that a text can use as they are.
const plainTags = ["b", "code", "em", "i", "kbd", "small", "strong"] as const;
type Part = ReactNode | ((children: ReactNode) => ReactNode);

/**
 * Translates a text with elements in it, so that a language can put them in its
 * own order:
 *
 *     rich("Open <b>{file}</b> or <link>read more</link>", {
 *       file: name,
 *       link: (text) => <a href="…">{text}</a>,
 *     })
 */
export const rich = (english: string, parts: Record<string, Part> = {}) =>
  markup(lookUp(english), parts);

/** The same for a text that is translated already, such as one from plural(). */
export function markup(
  text: string,
  parts: Record<string, Part> = {},
): ReactNode {
  const simple: Values = {};
  for (const [name, part] of Object.entries(parts))
    if (typeof part === "string" || typeof part === "number")
      simple[name] = part;
  // Split before filling in, so that a file name such as <b>.c stays text.
  const pieces: ReactNode[] = [];
  let rest = text;
  while (rest) {
    const match = rest.match(/<(\w+)>(.*?)<\/\1>|\{(\w+)\}/s);
    if (!match) break;
    if (match.index) pieces.push(rest.slice(0, match.index));
    const [whole, tag, inside, name] = match;
    if (name)
      pieces.push(
        name in simple
          ? fill(whole, simple)
          : ((parts[name] as ReactNode) ?? whole),
      );
    else {
      const children = markup(inside, parts);
      const wrap = parts[tag];
      const Plain = plainTags.find((plain) => plain === tag);
      pieces.push(
        typeof wrap === "function" ? (
          wrap(children)
        ) : Plain ? (
          <Plain>{children}</Plain>
        ) : (
          children
        ),
      );
    }
    rest = rest.slice(match.index! + whole.length);
  }
  if (rest) pieces.push(rest);
  return pieces.map((piece, i) => <Fragment key={i}>{piece}</Fragment>);
}
