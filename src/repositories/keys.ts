import {
  GitHubError,
  listRepositories,
  noKey,
  type Failure,
  type Fetch,
  type RepositoryInfo,
} from "../sync/github.ts";
import { t } from "../i18n/translate.ts";

// A fine-grained key belongs to one account or organization, so people who work
// in several need several. Clover finds out by itself which one fits.

// Problems of one key. Another key may not have them. When none works, explain
// the problem of the key that came closest.
const keyProblems: Failure[] = ["key", "missing", "permission"];

export async function withKeys<T>(
  keys: string[],
  use: (key: string) => Promise<T>,
): Promise<T> {
  let closest: GitHubError | undefined;
  for (const key of keys)
    try {
      return await use(key);
    } catch (error) {
      if (!(error instanceof GitHubError)) throw error;
      const rank = keyProblems.indexOf(error.failure);
      if (rank < 0) throw error;
      if (!closest || rank > keyProblems.indexOf(closest.failure))
        closest = error;
    }
  throw closest ?? new GitHubError("key", t("Add a GitHub key first."));
}

// Anyone can read a public repository.
export const forReading = (keys: string[]) => (keys.length ? keys : [noKey]);

// The repositories that any of the keys can see.
export async function listAll(
  keys: string[],
  fetcher?: Fetch,
  signal?: AbortSignal,
) {
  const found = new Map<number, RepositoryInfo>();
  const problems: unknown[] = [];
  for (const key of keys)
    try {
      for (const info of await listRepositories(key, fetcher, signal))
        found.set(info.repository, info);
    } catch (error) {
      problems.push(error);
    }
  if (problems.length && problems.length === keys.length) throw problems[0];
  return [...found.values()];
}
