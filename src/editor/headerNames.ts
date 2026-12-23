import { catalog } from "../catalog.ts";
import type { Doc } from "../model.ts";
import { dirname, relativePath } from "../paths.ts";
import type { UserLibrary } from "../userLibraries/library.ts";

export type HeaderName = { name: string; detail: string; likely: boolean };

// The headers a file can include. The workspace's own come first in quotes,
// written from the including file, then those of the libraries that the user
// added. In angle brackets the C library does.
export function headerNames(
  file: Doc,
  files: Doc[],
  quoted: boolean,
  year: number,
  added: UserLibrary[] = [],
): HeaderName[] {
  const own = quoted
    ? files
        .filter((f) => f.id !== file.id && f.name.endsWith(".h"))
        .map((f) => ({
          name: relativePath(dirname(file.name), f.name),
          detail: "Workspace",
          likely: true,
        }))
    : [];
  const taken = new Set(own.map(({ name }) => name));
  for (const library of added)
    for (const name of library.headers) {
      if (taken.has(name)) continue;
      taken.add(name);
      own.push({ name, detail: library.name, likely: quoted });
    }
  const libraries = catalog
    .filter(
      ({ header, edition, blocked }) =>
        !blocked &&
        !taken.has(header) &&
        !(quoted && edition) &&
        !(edition === "C23" && year < 2023),
    )
    .map(({ header, name, group, edition }) => ({
      name: header,
      detail: name === header ? group : name,
      likely: !!edition,
    }));
  return [...own, ...libraries];
}
