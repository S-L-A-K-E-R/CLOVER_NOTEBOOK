import test from "node:test";
import assert from "node:assert/strict";
import { newDoc, type Workspace } from "../src/model.ts";
import { changeProject, foldersWith } from "../src/project/changeProject.ts";
import { projectOptions } from "../src/project/projectOptions.ts";
import { standardWords } from "../src/editor/standardWords.ts";
import { symbolAt } from "../src/editor/symbols.ts";
import { applyUpdates, pathUpdates } from "../src/references/update.ts";
import { moveFiles, renameFolder } from "../src/workspace.ts";

const workspace = (files: Record<string, string>): Workspace => ({
  name: "Test",
  files: Object.entries(files).map(([name, text]) => newDoc(name, text)),
  tabs: [],
  active: "",
});
const read = (files: Record<string, string>, program = "main.c") => {
  const { include, defines } = projectOptions(
    workspace({ [program]: "", ...files }).files,
    program,
  );
  return { include, defines };
};

test("a Makefile gives its header folders and defines", () => {
  // The usual Makefile that finds all folders by itself.
  assert.deepEqual(
    read(
      {
        Makefile: `BUILD_DIR := ./build
SRC_DIRS := ./src
SRCS := $(shell find $(SRC_DIRS) -name '*.c')
INC_DIRS := $(shell find $(SRC_DIRS) -type d)
INC_FLAGS := $(addprefix -I,$(INC_DIRS))
CPPFLAGS := $(INC_FLAGS) -MMD -MP -DVERSION=\\"1.2\\" -DNAME='"a b"'
$(BUILD_DIR)/app: $(OBJS)
\t$(CC) $(OBJS) -o $@ $(LDFLAGS)
$(BUILD_DIR)/%.c.o: %.c
\tmkdir -p $(dir $@)
\t$(CC) $(CPPFLAGS) $(CFLAGS) -c $< -o $@
`,
        "src/list/list.h": "",
      },
      "src/main.c",
    ),
    {
      include: ["src", "src/list"],
      defines: ['VERSION="1.2"', 'NAME="a b"'],
    },
  );
  assert.deepEqual(
    read({
      Makefile: `# -Iwrong
MODULES = list tree
CFLAGS = -Wall \\
  -I inc $(MODULES:%=-Ilib/%/inc) -isystem \${THIRD} -DN=3 # -DNO
CFLAGS += -DMORE
THIRD = $(wildcard third/*)
include config.mk
`,
      "config.mk": "CPPFLAGS=-DFROM_CONFIG -Igone -I/usr/include",
      "inc/a.h": "",
      "lib/list/inc/list.h": "",
      "lib/tree/inc/tree.h": "",
      "third/json/json.h": "",
    }),
    {
      include: ["inc", "lib/list/inc", "lib/tree/inc", "third/json"],
      defines: ["FROM_CONFIG", "N=3", "MORE"],
    },
  );
});

test("a define that is not always there is left out", () => {
  const makefile = `CFLAGS = -DALWAYS
ifdef DEBUG
CFLAGS += -DDEBUG -Idebug
else
CFLAGS += -DNDEBUG
endif
debug: CFLAGS += -DSLOW
TEST_FLAGS = -DTESTING
REV = $(shell git describe)
CFLAGS += -DREV=$(REV)
`;
  assert.deepEqual(read({ Makefile: makefile, "debug/d.h": "" }), {
    include: ["debug"],
    defines: ["ALWAYS"],
  });
  // Only the tests get theirs.
  assert.deepEqual(
    read({
      Makefile: `app: main.c
\tgcc -DAPP -Iinc main.c -o app
test: test.c
\tgcc -DAPP -DTESTING test.c -o test
`,
      "inc/a.h": "",
    }),
    { include: ["inc"], defines: ["APP"] },
  );
});

test("CMake files give their header folders and defines", () => {
  const files = {
    "CMakeLists.txt": `cmake_minimum_required(VERSION 3.20)
project(demo VERSION 1.4.2 LANGUAGES C CXX) # a (comment
set(ROOT_INC "\${CMAKE_CURRENT_SOURCE_DIR}/include")
add_subdirectory(lib/list)
add_subdirectory(app)
add_definitions(-DGLOBAL "-DTITLE=\\"My app\\"")
if(WIN32)
  add_definitions(-DON_WINDOWS)
endif()
function(helper)
  add_definitions(-DNEVER)
endfunction()
`,
    "lib/list/CMakeLists.txt": `add_library(list list.c)
target_include_directories(list
  PUBLIC inc $<BUILD_INTERFACE:\${ROOT_INC}> $<INSTALL_INTERFACE:include>)
target_compile_definitions(list PUBLIC LIST_MAX=64)`,
    "app/CMakeLists.txt": `set(SOURCES main.c other.c)
add_executable(app \${SOURCES})
target_compile_definitions(app PRIVATE APP_VERSION="\${PROJECT_VERSION}" $<$<CONFIG:Debug>:DBG>)
add_executable(tests test.c)
target_compile_definitions(tests PRIVATE TESTING=1)`,
    "app/test.c": "",
    "lib/list/inc/list.h": "",
    "include/common.h": "",
  };
  const include = ["lib/list/inc", "include"];
  const shared = ["GLOBAL", 'TITLE="My app"', "LIST_MAX=64"];
  assert.deepEqual(read(files, "app/main.c"), {
    include,
    defines: [...shared, 'APP_VERSION="1.4.2"'],
  });
  assert.deepEqual(read(files, "app/test.c"), {
    include,
    defines: [...shared, "TESTING=1"],
  });
});

test("odd build files never stop Clover", () => {
  for (const text of [
    "A = $(A)\nCFLAGS = -I$(A) $(",
    "CFLAGS = $(foreach d,a b,$(foreach d,$d,-I$d)) ${",
    "define X\n-DNO\nendef\nCFLAGS=$(call X,1) -D -I",
    "X = $(X)$(X)$(X)\nCFLAGS := $(X)",
    "include Makefile",
  ])
    assert.deepEqual(read({ Makefile: text }).defines, [], text);
  for (const text of [
    "add_definitions(",
    ')))("',
    'set(A "${A}")\ninclude_directories(${${A}} [[x]])',
    "add_subdirectory(.)",
  ])
    assert.deepEqual(read({ "CMakeLists.txt": text }).defines, [], text);
});

test("the nearest build files count", () => {
  const files = {
    "one/Makefile": "CFLAGS=-Iinc -DONE",
    "one/inc/a.h": "",
    "two/Makefile": "CFLAGS=-Iinc -DTWO",
    "two/inc/a.h": "",
  };
  assert.deepEqual(read(files, "two/main.c"), {
    include: ["two/inc"],
    defines: ["TWO"],
  });
});

test("the user's settings are kept in a file and win over the build file", () => {
  let w = workspace({
    Makefile: "CFLAGS=-Iinc -DN=1",
    "main.c": "",
    "inc/a.h": "",
    "lib/b.h": "",
  });
  const options = () => projectOptions(w.files, "main.c");
  const settings = () => w.files.find((f) => f.name === "clover-project.json");
  // Saving what the build file says already writes nothing.
  assert.equal(changeProject(w, "main.c", options()), w);
  w = changeProject(w, "main.c", {
    include: ["inc", "lib"],
    defines: options().defines,
  });
  assert.deepEqual(JSON.parse(settings()!.source), { include: ["inc", "lib"] });
  assert.deepEqual(w.tabs, []);
  assert.deepEqual(options().include, ["inc", "lib"]);
  assert.deepEqual(options().defines, ["N=1"]);
  w = changeProject(w, "main.c", {
    include: ["inc"],
    defines: ["N=64", 'S="a=b"', "ON", "Z=007"],
  });
  assert.deepEqual(JSON.parse(settings()!.source), {
    defines: { N: 64, S: '"a=b"', ON: true, Z: "007" },
  });
  assert.deepEqual(options().defines, ["N=64", 'S="a=b"', "ON", "Z=007"]);
  // Back to the build file: nothing is left to keep.
  w = changeProject(w, "main.c", options().build);
  assert.equal(settings(), undefined);
});

test("other fields of the settings stay, and mistakes are named", () => {
  const w = workspace({
    "main.c": "",
    "a/x.h": "",
    "clover-project.json": '{"note": "mine", "include": ["a"]}',
  });
  const next = changeProject(w, "main.c", { include: [], defines: ["A"] });
  assert.deepEqual(JSON.parse(next.files[2].source), {
    defines: { A: true },
    note: "mine",
  });
  for (const [text, problem] of [
    ["{", /not valid JSON/],
    ["[]", /must hold an object/],
    ['{"include": "a"}', /"include" must be a list/],
    ['{"defines": {"a b": 1}}', /"defines" must be an object/],
  ] as const)
    assert.match(
      projectOptions(
        workspace({ "main.c": "", "clover-project.json": text }).files,
        "main.c",
      ).problem!,
      problem,
    );
});

const project = {
  Makefile: "CFLAGS = -Ilib/list/inc",
  "src/main.c": '#include "list.h"\nint main(void) { return first(); }\n',
  "lib/list/inc/list.h": "int first(void);\n",
  "lib/list/list.c": '#include "list.h"\nint first(void) { return 0; }\n',
  "other/list.h": "int second(void);\n",
};

test("the editor finds the headers of these folders", async () => {
  const w = workspace(project);
  const main = w.files[1];
  const words = standardWords("c17", main, w.files, main.id, main.source);
  const labels = words.map(({ label }) => label);
  assert.ok(labels.includes("first") && !labels.includes("second"));
  const { occurrences } = symbolAt(
    main,
    main.id,
    main.source.indexOf("first"),
    w.files,
  );
  assert.equal(occurrences.length, 3);
  assert.deepEqual(foldersWith(w, "list.h"), ["lib/list/inc", "other"]);
});

test("moving a header or its folder keeps the includes and settings right", () => {
  const w = workspace({
    ...project,
    "clover-project.json": '{ "include": ["lib/list/inc"] }',
  });
  const text = (all: Workspace, name: string) =>
    all.files.find((f) => f.name === name)!.source;
  const renamed = renameFolder(w, "lib/list/inc", "lib/list/api");
  const followed = applyUpdates(
    renamed,
    pathUpdates(w, renamed, { from: "lib/list/inc", to: "lib/list/api" }),
  );
  assert.match(text(followed, "clover-project.json"), /"lib\/list\/api"/);
  assert.match(text(followed, "Makefile"), /-Ilib\/list\/api/);
  assert.match(text(followed, "src/main.c"), /^#include "list\.h"/);
  // Out of the folder that the project names.
  const moved = moveFiles(w, [w.files[2]], "lib");
  const after = applyUpdates(moved, pathUpdates(w, moved));
  assert.match(text(after, "src/main.c"), /^#include "\.\.\/lib\/list\.h"/);
});
