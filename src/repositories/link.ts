import { dirname } from "../paths.ts";

// Finds "owner/name" in what the user typed or pasted: a link to any page of a
// repository, the address that `git clone` takes, or the name itself.
export function readLink(text: string) {
  const [, link, path] =
    text
      .trim()
      .match(
        /^((?:https?:\/\/)?(?:www\.)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])?(.*)$/i,
      ) ?? [];
  const [, owner, name, page = ""] =
    path?.match(/^([\w-]+)\/([\w.-]+)([/?#].*)?$/) ?? [];
  // Without a link, more than two parts are not a repository.
  if (!owner || (!link && page.replace("/", ""))) return;
  const repository = name.replace(/\.git$/, "");
  if (!repository || /^\.+$/.test(repository)) return;
  return {
    path: `${owner}/${repository}`,
    // The link leads to a branch or a file on one. Clover opens the default one.
    hasBranch: /^\/(tree|blob)\//.test(page),
  };
}

// Where in the repository a link leads, if anywhere: "/tree/main/src" is the folder src on
// the branch main. A branch with "/" in its name can't be told apart from a
// folder, so the first part counts.
export function readPlace(link: string) {
  const [, kind, branch, rest = ""] =
    /github\.com\/[^/]+\/[^/]+\/(tree|blob)\/([^/?#]+)\/?([^?#]*)/i.exec(
      link.trim(),
    ) ?? [];
  if (!branch) return { folder: "" };
  const path = decodePath(rest).replace(/\/+$/, "");
  return {
    branch: decodePath(branch),
    folder: kind === "tree" ? path : dirname(path),
  };
}
function decodePath(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
