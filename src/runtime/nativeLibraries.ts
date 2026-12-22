// Libraries compiled in advance by scripts/native-libraries.mjs. A program gets
// the headers and compiled objects of those it includes, and only those.
import { strFromU8, unzipSync } from "fflate";
import { basename } from "../paths.ts";
import type { Source } from "./protocol.ts";

export type LibraryInfo = {
  file: string;
  headers: string[];
  bytes: number;
  hash: string;
};
export type LibraryManifest = Record<string, LibraryInfo>;
export type NativeLibrary = {
  headers: Source[];
  objects: { name: string; bytes: Uint8Array }[];
};

// A workspace that brings its own copy of a header keeps using that copy.
export function neededLibraries(
  manifest: LibraryManifest,
  sources: string[],
  workspacePaths: string[],
) {
  const included = new Set(
    sources.flatMap((source) =>
      [...source.matchAll(/^[ \t]*#[ \t]*include[ \t]*[<"]([^">]+)[">]/gm)].map(
        (match) => match[1],
      ),
    ),
  );
  const own = new Set(workspacePaths.map(basename));
  return Object.keys(manifest).filter((id) => {
    const { headers } = manifest[id];
    return (
      headers.some((header) => included.has(header)) &&
      !headers.some((header) => own.has(header))
    );
  });
}

export function unpackLibrary(id: string, zip: Uint8Array): NativeLibrary {
  const library: NativeLibrary = { headers: [], objects: [] };
  for (const [path, bytes] of Object.entries(unzipSync(zip)))
    if (path.endsWith(".o"))
      library.objects.push({ name: `clover_${id}_${path}`, bytes });
    else library.headers.push({ path, content: strFromU8(bytes) });
  return library;
}
