// Compiles the libraries that the user added, each file once, and links them only
// into programs that include them. They live in a folder of their own, so none of
// their files can meet one of the workspace.
import type { BrowserClangRuntime } from "@wasm-idle/llvm-core/clang";
import { isCppSource } from "../language.ts";
import { join } from "../paths.ts";
import { foldersOf } from "../userLibraries/library.ts";
import type { LibraryBuild } from "../userLibraries/use.ts";
import type { Source } from "./protocol.ts";

// Tells plot.h and the other headers of clover-libraries, and programs that
// want to know, that this program shows its output here.
export const inCloverNotebook = "-DCLOVER_NOTEBOOK";

const home = "clover_libraries";

// Compiled files stay in the browser, because a large library can take many
// seconds. The key of a library changes with its contents. Raise the number when
// the compiler or the way of compiling changes.
const cacheName = "clover-user-libraries-llvm-22-v1";
const openCache = async () =>
  globalThis.caches?.open(cacheName).catch(() => undefined);
const address = (object: string) =>
  new URL("/" + encodeURI(object), self.location.origin).href;

async function savedObject(object: string, settings: string) {
  const cache = await openCache();
  const found = await cache?.match(address(object)).catch(() => undefined);
  if (found?.headers.get("x-settings") !== encodeURIComponent(settings)) return;
  return new Uint8Array(await found.arrayBuffer());
}
async function saveObject(object: string, settings: string, bytes: Uint8Array) {
  const cache = await openCache();
  await cache
    ?.put(
      address(object),
      new Response(Uint8Array.from(bytes), {
        headers: { "x-settings": encodeURIComponent(settings) },
      }),
    )
    // Without room it is compiled again next time.
    .catch(() => undefined);
}
// Forgets what was compiled from libraries that are not there anymore.
export async function forgetCompiled(kept: { key: string }[]) {
  const cache = await openCache();
  for (const request of (await cache?.keys()) ?? []) {
    const [, , key] = decodeURI(new URL(request.url).pathname).split("/");
    if (!kept.some((library) => library.key === key))
      await cache!.delete(request);
  }
}
const folderOf = (library: LibraryBuild) => `${home}/${library.key}`;

// What this compiler already has. A new compiler starts empty.
type State = { mounted: Set<string>; compiled: Map<string, string> };
const states = new WeakMap<BrowserClangRuntime, State>();
function stateOf(compiler: BrowserClangRuntime) {
  let state = states.get(compiler);
  if (!state)
    states.set(compiler, (state = { mounted: new Set(), compiled: new Map() }));
  return state;
}

function write(compiler: BrowserClangRuntime, root: string, files: Source[]) {
  const encoder = new TextEncoder();
  const paths = files.map((file) => ({ path: join(root, file.path) }));
  for (const folder of foldersOf(paths)) compiler.memfs.addDirectory(folder);
  for (const file of files)
    compiler.memfs.addFile(join(root, file.path), encoder.encode(file.content));
}

// Returns how a program finds them. The workspace and the C library come first,
// so a library can never replace <string.h> for the program.
export function mountUserLibraries(
  compiler: BrowserClangRuntime,
  libraries: LibraryBuild[] = [],
) {
  const { mounted } = stateOf(compiler);
  for (const library of libraries) {
    if (mounted.has(library.key)) continue;
    write(compiler, folderOf(library), library.files);
    mounted.add(library.key);
  }
  return libraries.length
    ? [
        ...publicFolders(libraries),
        ...plainMath,
        ...libraries.flatMap(definesOf),
      ]
    : [];
}
// The compiler package claims to have SSE and AVX, but only imitates a part of
// them. Libraries that choose such code by themselves then fail or calculate
// wrongly, so they get their ordinary code, also in the headers that a program
// includes. scripts/native-libraries.mjs does the same.
const plainMath = "SSE SSE2 SSE3 SSSE3 SSE4_1 SSE4_2 AVX AVX2"
  .split(" ")
  .map((name) => `-U__${name}__`);
const definesOf = ({ defines }: LibraryBuild) =>
  defines.map((define) => "-D" + define);
const publicFolders = (libraries: LibraryBuild[]) =>
  libraries.flatMap((library) =>
    library.includeFolders.flatMap((folder) => [
      "-idirafter",
      join(folderOf(library), folder).replace(/\/$/, ""),
    ]),
  );

// Returns the compiled files. Throws if one has an error, which is then in the
// compiler's output.
export async function compileUserLibraries(
  compiler: BrowserClangRuntime,
  libraries: LibraryBuild[],
  bundled: Source[],
  // Whether the program is built with the newer C library, as for C++ and C23.
  modern = false,
) {
  const objects: string[] = [];
  if (!libraries.length) return objects;
  const { compiled } = stateOf(compiler);
  // Apart from the workspace, whose headers a library must not see.
  const shared = home + "/bundled";
  write(compiler, shared, bundled);
  for (const library of libraries) {
    const root = folderOf(library);
    const args = [
      "-fgnuc-version=4.2.1",
      inCloverNotebook,
      "-O2",
      // Unused functions can then be left out of the finished program.
      "-fvisibility=hidden",
      // The user can't act on warnings in someone else's code.
      "-w",
      ...[...library.includeFolders, ...library.privateFolders].map(
        (folder) => "-I" + join(root, folder).replace(/\/$/, ""),
      ),
      ...publicFolders(libraries.filter((other) => other !== library)),
      "-idirafter",
      shared,
      "-DRAYMATH_STATIC_INLINE",
      ...plainMath,
      ...definesOf(library),
    ];
    // Another library that it uses can change, and then the folders differ.
    for (const { path, content } of library.units) {
      // Without a choice, what Clang and GCC use when a project has none.
      const standard = isCppSource(path)
        ? (library.cppStandard ?? "gnu++17")
        : (library.cStandard ?? "gnu17");
      const compileArgs = ["-std=" + standard, ...args];
      // The number changes with the settings in modernToolchain.ts, because
      // what was compiled before does not fit then.
      const settings = (modern ? "modern 2\n" : "") + compileArgs.join("\n");
      const input = join(root, path);
      const object = `${root}/${path.replace(/\W/g, "_")}.o`;
      if (compiled.get(object) !== settings) {
        compiled.delete(object);
        const code =
          content ??
          library.files.find((file) => file.path === path)?.content ??
          "";
        const saved = await savedObject(object, settings);
        if (saved) compiler.memfs.addFile(object, saved);
        else {
          if (content !== undefined) write(compiler, root, [{ path, content }]);
          await compiler.compile({
            input,
            code,
            obj: object,
            language: isCppSource(path) ? "CPP" : "C",
            compileArgs,
            sourceAlreadyMounted: true,
          });
          await saveObject(
            object,
            settings,
            compiler.memfs.getFileContents(object),
          );
        }
        compiled.set(object, settings);
      }
      objects.push(object);
    }
  }
  return objects;
}

// Messages name files like "greet (library)/src/greet.c".
export const readableLog = (log: string, libraries: LibraryBuild[]) =>
  libraries.reduce(
    (text, library) =>
      text.replaceAll(folderOf(library) + "/", library.name + " (library)/"),
    log,
  );
