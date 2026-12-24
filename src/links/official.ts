import type { RepositoryInfo } from "../sync/github.ts";

// Decides whether code from a link is Clover Notebook's own, which can run
// without a warning. A link must never have a say in this: only what GitHub and
// our own website answer counts, and any doubt means no.

// GitHub's number for the organization clover-notebook. Unlike the name, nobody
// else can ever get it.
const organization = 372437149;

// Only the default branch, where every change was merged by us. Others can hold
// work that nobody has checked. GitHub also shows commits of strangers' forks
// under our address, but never as a branch.
export const isOfficialRepository = (info: RepositoryInfo, branch: string) =>
  info.owner === organization && branch === info.branch;

// The website publishes a hash of each example in its documentation.
export const examplesUrl = "https://clover-notebook.net/examples.json";
const patience = 3000;

/** What the website lists for an example: SHA-256 of name, zero byte, code. */
export async function exampleHash(name: string, code: string) {
  const bytes = new TextEncoder().encode(name + "\0" + code);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function isOfficialExample(
  name: string,
  code: string,
  fetcher: typeof fetch = fetch,
) {
  try {
    // The request is the same for every link and says nothing about the code.
    const answer = await fetcher(examplesUrl, {
      cache: "no-cache",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.timeout(patience),
    });
    if (!answer.ok) return false;
    const { sha256 } = await answer.json();
    return (
      Array.isArray(sha256) && sha256.includes(await exampleHash(name, code))
    );
  } catch {
    // Offline, or the list is unreadable.
    return false;
  }
}
