import assert from "node:assert/strict";
import test from "node:test";
import { cell, newDoc, type Doc, type Workspace } from "../src/model.ts";
import { resolveInclude } from "../src/paths.ts";
import { applyUpdates, pathUpdates } from "../src/references/update.ts";
import { moveFiles, renameFile, renameFolder } from "../src/workspace.ts";

const workspace = (
  files: Record<string, string | Doc["cells"]>,
): Workspace => ({
  name: "Test",
  tabs: [],
  active: "",
  files: Object.entries(files).map(([name, content]) =>
    typeof content === "string"
      ? { ...newDoc(name), cells: undefined, source: content }
      : { ...newDoc(name), source: "", cells: content },
  ),
});
const id = (w: Workspace, name: string) =>
  w.files.find((f) => f.name === name)!.id;
const text = (w: Workspace, name: string) =>
  w.files.find((f) => f.name === name)!.source;

function rename(w: Workspace, from: string, to: string) {
  const isFile = w.files.some((f) => f.name === from);
  const next = isFile
    ? renameFile(w, id(w, from), to)
    : renameFolder(w, from, to);
  const updates = pathUpdates(w, next, isFile ? undefined : { from, to });
  return { next: applyUpdates(next, updates), updates };
}

test("a renamed header is renamed in every #include, however it is written", () => {
  const w = workspace({
    "src/main.c": `#include <stdio.h>
#include "../include/list.h"
  #  include "include/list.h" // the list
#include <include/list.h>
#if __has_include("../include/list.h")
#endif
// list.h
`,
    "include/list.h": '#include "./node.h"\n',
    "include/node.h": '#include "list.h"\n',
    "include/list.hpp": "",
    "other/list.h": "",
    "other/a.c": '#include "list.h"\n',
  });
  const { next, updates } = rename(w, "include/list.h", "include/queue.h");
  assert.equal(
    text(next, "src/main.c"),
    `#include <stdio.h>
#include "../include/queue.h"
  #  include "include/queue.h" // the list
#include <include/queue.h>
#if __has_include("../include/queue.h")
#endif
// list.h
`,
  );
  assert.equal(text(next, "include/node.h"), '#include "queue.h"\n');
  assert.equal(text(next, "include/queue.h"), '#include "./node.h"\n');
  assert.equal(text(next, "other/a.c"), '#include "list.h"\n');
  assert.equal(updates.length, 5);
});

test("a moved file still reaches the files it includes", () => {
  const w = workspace({
    "main.c": '#include "list.h"\n#include "util/log.h"\n',
    "list.h": '#include "util/log.h"\n',
    "util/log.h": "",
  });
  const moved = moveFiles(w, [w.files[1]], "lib/core");
  const next = applyUpdates(moved, pathUpdates(w, moved));
  assert.equal(
    text(next, "main.c"),
    '#include "lib/core/list.h"\n#include "util/log.h"\n',
  );
  // From the folder of list.h before, so from its new one now.
  assert.equal(text(next, "lib/core/list.h"), '#include "../../util/log.h"\n');
});

test("a header reached through an include folder keeps its short name", () => {
  const w = workspace({
    "src/main.c": "#include <my/list.h>\n",
    "include/my/list.h": "",
  });
  assert.equal(
    text(
      rename(w, "include/my/list.h", "include/my/queue.h").next,
      "src/main.c",
    ),
    "#include <my/queue.h>\n",
  );
  assert.equal(rename(w, "include", "headers").updates.length, 0);
});

test("a new name never makes another #include reach the wrong file", () => {
  const w = workspace({
    "src/main.c": '#include "list.h"\n',
    "list.h": "",
    "src/old.h": "",
  });
  assert.equal(
    text(rename(w, "src/old.h", "src/list.h").next, "src/main.c"),
    '#include "../list.h"\n',
  );
});

test("random moves keep every #include on its file", () => {
  let seed = 7;
  const random = (n: number) =>
    (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  const folders = ["", "a", "a/b", "c", "c/a"];
  for (let round = 0; round < 400; round++) {
    const names = new Set<string>();
    while (names.size < 6)
      names.add(
        [folders[random(5)], "xyz"[random(3)] + ".h"].filter(Boolean).join("/"),
      );
    const w = workspace(
      Object.fromEntries(
        [...names].map((name) => [
          name,
          Array.from(
            { length: 3 },
            () =>
              `#include "${["", "../", "a/", "./", "../a/", "c/"][random(6)]}${"xyz"[random(3)]}.h"\n`,
          ).join(""),
        ]),
      ),
    );
    const file = w.files[random(6)];
    const target = ["", "d/", "a/", "c/"][random(4)] + "wxyz"[random(4)] + ".h";
    if (names.has(target)) continue;
    const { next } = rename(w, file.name, target);
    const reach = (w: Workspace) => {
      const headers = new Map(w.files.map((f) => [f.name, f.id]));
      return w.files.map((f) =>
        [...f.source.matchAll(/"(.*)"/g)].map((m) =>
          resolveInclude(headers, f.name, m[1]),
        ),
      );
    };
    const after = reach(next);
    for (const [i, found] of reach(w).entries())
      for (const [j, id] of found.entries())
        if (id) assert.equal(after[i][j], id, JSON.stringify([w, target]));
  }
});

test("names of files in the code change too, but not other text", () => {
  const w = workspace({
    "main.c": `FILE *f = fopen("data/input.txt", "r");
puts("input.txt"); // "data/input.txt"
puts("read data/input.txt");
FILE *g = fopen("data/out.txt", "w");
`,
    "data/input.txt": "",
  });
  assert.equal(
    text(rename(w, "data/input.txt", "data/numbers.txt").next, "main.c"),
    text(w, "main.c").replace('fopen("data/input', 'fopen("data/numbers'),
  );
  assert.equal(
    text(rename(w, "data", "assets").next, "main.c"),
    text(w, "main.c")
      .replace('fopen("data/input', 'fopen("assets/input')
      .replace('"data/out', '"assets/out'),
  );
});

test("a Makefile follows sources, objects and folders", () => {
  const w = workspace({
    Makefile: `# list.c is old
SRC_DIR := src
CFLAGS = -Iinclude -Wall
SRCS = src/list.c $(SRC_DIR)/main.c
OBJS = build/list.o main.o
app: $(OBJS)
\t$(CC) $(wildcard src/*.c) -I include
list.o: src/list.c include/list.h
\tcd src && ls
.PHONY: src
`,
    "src/list.c": "",
    "src/main.c": "",
    "include/list.h": "",
  });
  assert.equal(
    text(rename(w, "src/list.c", "src/queue.c").next, "Makefile"),
    `# list.c is old
SRC_DIR := src
CFLAGS = -Iinclude -Wall
SRCS = src/queue.c $(SRC_DIR)/main.c
OBJS = build/queue.o main.o
app: $(OBJS)
\t$(CC) $(wildcard src/*.c) -I include
queue.o: src/queue.c include/list.h
\tcd src && ls
.PHONY: src
`,
  );
  const folder = text(rename(w, "src", "code").next, "Makefile");
  assert.match(folder, /SRC_DIR := code\n/);
  assert.match(folder, /SRCS = code\/list\.c \$\(SRC_DIR\)\/main\.c\n/);
  assert.match(folder, /wildcard code\/\*\.c/);
  assert.match(folder, /cd code &&/);
  assert.match(folder, /\.PHONY: src\n/);
  assert.match(
    text(rename(w, "include", "inc").next, "Makefile"),
    /-Iinc -Wall[^]*-I inc\n[^]*inc\/list\.h/,
  );
  // $(SRC_DIR) can't follow one file to another folder.
  const { updates } = rename(w, "src/main.c", "main.c");
  assert.deepEqual(
    updates.map((u) => u.text),
    [undefined],
  );
});

test("a CMake file and other project files follow", () => {
  const w = workspace({
    "CMakeLists.txt": `project(src)
add_executable(app src/main.c \${CMAKE_SOURCE_DIR}/src/list.c)
target_include_directories(app PRIVATE include)
add_subdirectory(src)
`,
    "src/CMakeLists.txt": "add_library(list list.c ../include/list.h)\n",
    "src/list.c": "",
    "src/main.c": "",
    "include/list.h": "",
    "app.cbp": '<Unit filename="src\\list.c" /><Add directory="include" />',
    ".vscode/tasks.json":
      '{"args": ["-g", "${workspaceFolder}/src/list.c"], "label": "list"}',
    "build.sh": "gcc src/list.c src/main.c -o app\n",
    "notes.txt": "src/list.c",
  });
  const file = rename(w, "src/list.c", "src/queue.c").next;
  assert.match(
    text(file, "CMakeLists.txt"),
    /src\/main\.c \$\{CMAKE_SOURCE_DIR\}\/src\/queue\.c/,
  );
  assert.equal(
    text(file, "src/CMakeLists.txt"),
    "add_library(list queue.c ../include/list.h)\n",
  );
  assert.match(text(file, "app.cbp"), /"src\\queue\.c"/);
  assert.match(text(file, ".vscode/tasks.json"), /Folder\}\/src\/queue\.c"/);
  assert.match(text(file, "build.sh"), /^gcc src\/queue\.c /);
  assert.equal(text(file, "notes.txt"), "src/list.c");

  const folder = rename(w, "src", "code").next;
  assert.match(
    text(folder, "CMakeLists.txt"),
    /^project\(src\)[^]*code\/main\.c[^]*add_subdirectory\(code\)/,
  );
  const headers = rename(w, "include", "lib/include").next;
  assert.match(text(headers, "CMakeLists.txt"), /PRIVATE lib\/include\)/);
  assert.match(text(headers, "app.cbp"), /directory="lib\/include"/);
});

test("links, pictures and commands in Markdown follow", () => {
  const w = workspace({
    "docs/guide.md": `[code](../src/list.c#L4 "title") ![x](my%20plot.png) <img src="my plot.png">
[site](https://a.b/list.c) \`src/list.c\` list.c
[ref]: ../src/list.c

\`\`\`sh
gcc src/list.c
\`\`\`
\`\`\`c
"src/list.c"
\`\`\`
[folder](../src/)
`,
    "docs/my plot.png": "",
    "src/list.c": "",
  });
  const file = text(rename(w, "src/list.c", "src/a b.c").next, "docs/guide.md");
  assert.match(file, /\[code\]\(\.\.\/src\/a%20b\.c#L4 "title"\)/);
  assert.match(file, /\(https:\/\/a\.b\/list\.c\) `src\/a b\.c` list\.c/);
  assert.match(file, /\[ref\]: \.\.\/src\/a%20b\.c/);
  assert.match(file, /gcc src\/a b\.c/);
  assert.match(file, /"src\/list\.c"/);
  const picture = text(
    rename(w, "docs/my plot.png", "img/p.png").next,
    "docs/guide.md",
  );
  assert.match(picture, /!\[x\]\(\.\.\/img\/p\.png\) <img src="\.\.\/img\/p/);
  const moved = text(rename(w, "docs/guide.md", "guide.md").next, "guide.md");
  assert.match(moved, /\[code\]\(src\/list\.c#L4/);
  assert.match(moved, /\(docs\/my%20plot\.png\)/);
  assert.match(moved, /\[folder\]\(src\/\)/);
});

test("notebook cells follow, and can be left out one by one", () => {
  const w = workspace({
    "lab/try.ccnb": [
      cell("code", '#include "helper.h"\n'),
      cell("markdown", "See [it](helper.h)"),
    ],
    "lab/helper.h": "",
  });
  const next = renameFile(w, w.files[1].id, "lab/tools.h");
  const updates = pathUpdates(w, next);
  const done = applyUpdates(next, updates, new Set([updates[1].key]));
  assert.deepEqual(
    done.files[0].cells!.map((c) => c.source),
    ['#include "tools.h"\n', "See [it](helper.h)"],
  );
});

test("a name that could mean several files is left to the user", () => {
  const w = workspace({
    Makefile: "A = $(X)/list.c\n",
    "a/list.c": "",
    "b/list.c": "",
  });
  assert.deepEqual(
    rename(w, "a/list.c", "a/queue.c").updates.map((u) => u.text),
    [undefined],
  );
});
