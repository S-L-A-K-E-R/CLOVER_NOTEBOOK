import { newDoc, validPath } from "../model";
import { join } from "../paths";
import type { Source } from "../runtime/protocol";

// Its files as documents in a folder, to read and change them.
export const libraryDocs = (folder: string, files: Source[]) =>
  files
    .map((file) => ({ ...file, path: join(folder, file.path) }))
    .filter((file) => validPath(file.path))
    .map((file) => newDoc(file.path, file.content));

// The same files that people find on GitHub in examples/library.
const root = "../../examples/library/";
const example = import.meta.glob<string>("../../examples/library/**/*", {
  query: "?raw",
  import: "default",
});
export async function exampleLibrary() {
  const name = "greet";
  const files = await Promise.all(
    Object.entries(example).map(async ([path, read]) => ({
      path: path.slice(root.length),
      content: await read(),
    })),
  );
  return { name, files };
}
