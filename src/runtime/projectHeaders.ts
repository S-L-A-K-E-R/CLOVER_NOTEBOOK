// The folders that Clang searches for headers are "/include" and more, and a
// workspace is at "/" as well. So `#include "list.h"` finds the project's
// include/list.h among the headers of the compiler, and Clang would keep quiet
// about the mistakes in it.
const folder = "include/";

// Has Clang treat these headers as the project's own.
export const ownHeaderFlags = (files: { path: string }[]) =>
  files
    .filter(({ path }) => path.startsWith(folder))
    .map(
      ({ path }) => "--no-system-header-prefix=" + path.slice(folder.length),
    );
