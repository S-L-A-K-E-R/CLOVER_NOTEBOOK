import { readLink, readPlace } from "../repositories/link.ts";

// Links that open Clover with code in it. Everything is after the "#", which
// browsers never send to a server:
//
//   #repo=owner/name&branch=main&file=src/main.c   a repository on GitHub
//   #name=plot.c&code=<UTF-8 as base64url>         one file
//
// Anyone can write such a link, so it can't say anything about whether its code
// is safe. See official.ts.
export type RepositoryLink = {
  type: "repository";
  // "owner/name"
  path: string;
  // Without one, the default branch.
  branch?: string;
  // The file to show first.
  file?: string;
};
export type SnippetLink = { type: "snippet"; name: string; code: string };

/** Undefined if the address is not such a link at all. */
export function readCodeLink(
  hash: string,
): RepositoryLink | SnippetLink | "damaged" | undefined {
  const values = new URLSearchParams(hash.replace(/^#/, ""));
  const repository = values.get("repo");
  if (repository !== null) {
    const link = readLink(repository);
    const branch =
      values.get("branch") || readPlace(repository).branch || undefined;
    if (!link || (branch && !isBranch(branch))) return "damaged";
    const file = values.get("file") || undefined;
    return { type: "repository", path: link.path, branch, file };
  }
  const code = values.get("code");
  if (code === null) return;
  const name = values.get("name");
  const text = decode(code);
  if (!name || text === undefined) return "damaged";
  return { type: "snippet", name, code: text };
}

// The name becomes part of an address, where ".." would lead to something else
// than a branch, such as a pull request of a stranger.
const isBranch = (name: string) =>
  name.split("/").every((part) => !/^\.{0,2}$/.test(part));

function decode(code: string) {
  try {
    const binary = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      Uint8Array.from(binary, (character) => character.charCodeAt(0)),
    );
  } catch {
    return;
  }
}

/** The part of a link after the "#". */
export function repositoryHash({
  path,
  branch,
  file,
}: Omit<RepositoryLink, "type">) {
  const encode = (text: string) =>
    encodeURIComponent(text)
      .replaceAll("%2F", "/")
      // Chats often leave a bracket at the end out of the link.
      .replace(/[()]/g, (bracket) => (bracket === "(" ? "%28" : "%29"));
  return (
    "repo=" +
    path +
    (branch ? "&branch=" + encode(branch) : "") +
    (file ? "&file=" + encode(file) : "")
  );
}
