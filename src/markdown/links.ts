import type { Doc } from "../model.ts";
import { dirname, join, resolvePath } from "../paths.ts";

// Where a relative link or image in a Markdown file leads in the workspace.

export type FileLink = { path: string; hash: string; line?: number };

function decode(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Undefined for an address outside the workspace, such as https: or mailto: */
export function fileLink(href: string, from: string): FileLink | undefined {
  if (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(href)) return;
  const [, address, , fragment = ""] = /^([^?#]*)(\?[^#]*)?(?:#(.*))?$/s.exec(
    href,
  )!;
  const target = decode(address);
  const hash = decode(fragment);
  const line = /^L(\d+)/.exec(hash)?.[1];
  return {
    // As on GitHub, a leading slash means the root.
    path: !target
      ? from
      : resolvePath(
          target.startsWith("/") ? target : join(dirname(from), target),
        ),
    hash,
    line: line ? Number(line) : undefined,
  };
}

export const linkedFile = (link: FileLink, files: Doc[]) =>
  files.find((file) => file.name === link.path);
