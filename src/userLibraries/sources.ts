import { readImport } from "../imports.ts";
import type { Doc } from "../model.ts";
import { basename, isInside } from "../paths.ts";
import { forReading, withKeys } from "../repositories/keys.ts";
import type { Source } from "../runtime/protocol.ts";
import {
  findRepository,
  GitHubError,
  Repository,
  type Fetch,
} from "../sync/github.ts";
import { readTree } from "../sync/tree.ts";
import { decodeText } from "../textFormat.ts";
import type { LibraryOrigin } from "./library.ts";
import { maxFiles, mayBelong } from "./read.ts";
import { t } from "../i18n/translate.ts";

// The places a library can come from. Each gives the files that may belong to it
// and a name for it, which readLibrary turns into a library.
export type Found = { files: Source[]; name: string; origin?: LibraryOrigin };

const asSources = (docs: Doc[]) =>
  docs
    .filter((doc) => !doc.bytes && !doc.cells)
    .map((doc): Source => ({ path: doc.name, content: doc.source }));

// A folder of the computer, some files, or a ZIP.
export async function fromFiles(input: File[]): Promise<Found> {
  const folder = input[0].webkitRelativePath?.split("/")[0];
  const batch = await readImport(input, {
    // Without the chosen folder, whose name can be like that of a file: "log.c".
    pathOf: (file) =>
      file.webkitRelativePath?.replace(/^[^/]*\//, "") || file.name,
    wanted: folder ? (path) => mayBelong(folder + "/" + path) : mayBelong,
  });
  return {
    files: asSources(batch.files),
    // GitHub adds the branch to the name of a ZIP.
    name: folder || batch.name.replace(/-(main|master)$/, ""),
  };
}

export const fromWorkspace = (docs: Doc[], folder: string): Found => ({
  files: asSources(docs.filter((doc) => isInside(doc.name, folder))),
  name: basename(folder),
});

export async function fromGitHub(
  origin: LibraryOrigin,
  keys: string[],
  fetcher: Fetch,
  signal: AbortSignal,
  onProgress: (done: number, total: number) => void = () => {},
): Promise<Found> {
  const { folder } = origin;
  const name = basename(folder || origin.path);
  return withKeys(forReading(keys), async (token) => {
    const info = await findRepository(token, origin.path, fetcher, signal);
    const repository = new Repository(
      { token, ...info, branch: origin.branch ?? info.branch },
      fetcher,
      "open",
    ).withSignal(signal);
    const head = await repository.head();
    const wanted = [...readTree(head.entries).files]
      .filter(([path]) => isInside(path, folder))
      .map(([path, sha]) => ({
        path: folder ? path.slice(folder.length + 1) : path,
        sha,
      }))
      .filter(({ path }) => mayBelong(name + "/" + path));
    if (!wanted.length)
      throw new GitHubError(
        "other",
        folder
          ? t("The folder {folder} of {path} has no C or C++ files.", {
              folder,
              path: info.path,
            })
          : t("{path} has no C or C++ files.", { path: info.path }),
      );
    if (wanted.length > maxFiles)
      throw new GitHubError(
        "other",
        t(
          "This library is too large. Clover Notebook takes up to {maxFiles} files, and it has {count}. A link to one folder of it may work.",
          { maxFiles, count: wanted.length },
        ),
      );
    const total = new Set(wanted.map(({ sha }) => sha)).size;
    let done = 0;
    onProgress(done, total);
    const contents = await repository.readAll(
      wanted.map(({ sha }) => sha),
      () => onProgress(++done, total),
    );
    return {
      name,
      origin: { ...origin, path: info.path },
      files: wanted.flatMap(({ path, sha }) => {
        const text = decodeText(contents.get(sha)!);
        return text ? [{ path, content: text.source }] : [];
      }),
    };
  });
}
