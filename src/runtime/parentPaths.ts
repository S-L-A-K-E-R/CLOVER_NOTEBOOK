import { resolvePath } from "../paths.ts";

type HostMemory = {
  u8: Uint8Array;
  check: () => void;
  readStr: (at: number, length: number) => string;
};
type PathCall = (
  dir: number,
  flags: number,
  at: number,
  length: number,
  ...rest: unknown[]
) => number;
type CompilerFiles = {
  hostMem_: unknown;
  exports: Record<string, unknown>;
};

const resolved = (path: string) =>
  /(^|\/)\.\.(\/|$)|\/\.(\/|$)/.test(path)
    ? (path.startsWith("/") ? "/" : "") + (resolvePath(path) || ".")
    : path;

// Clang asks for `#include "../include/list.h"` in src/main.c as
// "src/../include/list.h". The compiler's in-memory file system compares paths
// literally and has no such file, so resolve ".." before it looks, and the "." of
// `#include "./list.h"` too.
export function supportParentPaths(files: CompilerFiles) {
  // Each tool run installs its own memory, which reads the requested paths.
  let memory: HostMemory;
  Object.defineProperty(files, "hostMem_", {
    configurable: true,
    get: () => memory,
    set(next: HostMemory) {
      memory = next;
      const read = next.readStr.bind(next);
      next.readStr = (at, length) => resolved(read(at, length));
    },
  });
  // Folders are looked up inside WebAssembly, straight from the tool's memory.
  // Lend it the resolved path for the call, then put the original back.
  const wrap =
    (call: PathCall): PathCall =>
    (dir, flags, at, length, ...rest) => {
      memory.check();
      const original = memory.u8.slice(at, at + length);
      const path = new TextDecoder().decode(original);
      const target = resolved(path);
      if (target === path) return call(dir, flags, at, length, ...rest);
      const bytes = new TextEncoder().encode(target);
      memory.u8.set(bytes, at);
      const status = call(dir, flags, at, bytes.length, ...rest);
      memory.check();
      memory.u8.set(original, at);
      return status;
    };
  files.exports = {
    ...files.exports,
    path_open: wrap(files.exports.path_open as PathCall),
    path_filestat_get: wrap(files.exports.path_filestat_get as PathCall),
  };
}
