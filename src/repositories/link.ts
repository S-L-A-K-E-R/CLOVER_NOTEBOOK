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
