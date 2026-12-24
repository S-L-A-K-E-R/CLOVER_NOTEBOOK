import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { newDoc } from "../src/model.ts";
import { readLink, readPlace } from "../src/repositories/link.ts";
import { includesOf, sortHeaders } from "../src/userLibraries/library.ts";
import { matches, readManifest } from "../src/userLibraries/manifest.ts";
import {
  isProgram,
  mayBelong,
  readLibrary,
} from "../src/userLibraries/read.ts";
import {
  fromFiles,
  fromGitHub,
  fromWorkspace,
} from "../src/userLibraries/sources.ts";
import { headerDocs, librariesFor } from "../src/userLibraries/use.ts";
import { signatures } from "../src/editor/signatures.ts";
import { FakeGitHub } from "./fakeGitHub.ts";

const files = (contents: Record<string, string>) =>
  Object.entries(contents).map(([path, content]) => ({ path, content }));
const read = (contents: Record<string, string>, name = "demo") =>
  readLibrary(files(contents), name);
const header = "int demo(int amount);\n";
const main = "int main(void) {\n  return 0;\n}\n";

const folder = (root: string) =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = `${entry.parentPath}/${entry.name}`.replace("//", "/");
        return [path.slice(root.length), readFileSync(path, "utf8")];
      }),
  );

test("the example library is understood completely", () => {
  const contents = folder("examples/library/");
  const { library, missing } = read(contents, "library");
  assert.deepEqual(missing, []);
  assert.deepEqual(
    { ...library, key: "", files: library.files.length },
    {
      key: "",
      name: "greet",
      version: "1.0.0",
      description:
        "Writes greetings. An example of a library for Clover Notebook.",
      license: "MIT",
      documentation: undefined,
      keywords: ["hello", "text"],
      headers: ["greet.h"],
      language: undefined,
      cStandard: undefined,
      cppStandard: undefined,
      includeFolders: ["include"],
      privateFolders: [],
      sources: ["src/greet.c", "src/marks.c"],
      implementations: [],
      defines: ["GREET_MAX_NAME=32"],
      examples: ["examples/hello.c"],
      files: 8,
      origin: undefined,
    },
  );
});

test("the example library in C++ is understood completely", () => {
  const { library, missing } = read(folder("examples/library-cpp/"));
  assert.deepEqual(missing, []);
  assert.equal(library.name, "shapes");
  assert.equal(library.language, "c++");
  assert.equal(library.cppStandard, "c++20");
  assert.deepEqual(library.headers, ["shapes.hpp"]);
  assert.deepEqual(library.sources, ["src/checks.cpp", "src/shapes.cpp"]);
  assert.deepEqual(library.examples, ["examples/areas.cpp"]);
});

const cppFiles = {
  "include/box.hpp": "#pragma once\n#include <string>\nclass Box {};\n",
  "include/detail/box_impl.ipp": "template <typename T> T same(T t);\n",
  "src/box.cc": '#include "box.hpp"\n',
  "src/extra.cxx": '#include "box.hpp"\n',
  "src/plain.c": "int plain(void) { return 1; }\n",
  "src/box.module.cc": "module;\n#include <string>\nexport module box;\n",
  "tests/box_test.cpp": "auto main() -> int { return 0; }\n",
  "examples/open.cpp": "auto main() -> int { return 0; }\n",
};

test("C++ projects: headers, sources, programs and modules", () => {
  const { library } = read(cppFiles);
  assert.deepEqual(library.headers, ["box.hpp"]);
  assert.deepEqual(library.sources, [
    "src/box.cc",
    "src/extra.cxx",
    "src/plain.c",
  ]);
  assert.deepEqual(library.examples, ["examples/open.cpp"]);
  assert.equal(library.language, "c++");
});

test("the C++ standard comes from the manifest, or from what the files use", () => {
  const standard = (contents: Record<string, string>) =>
    read(contents).library.cppStandard;
  assert.equal(standard({ "a.h": header, "a.c": "" }), undefined);
  assert.equal(standard(cppFiles), "gnu++17");
  assert.equal(
    standard({ "a.hpp": "#include <span>\nclass A {};\n" }),
    "gnu++20",
  );
  assert.equal(
    standard({ "a.hpp": "template <class T>\nconcept Any = true;\n" }),
    "gnu++20",
  );
  assert.equal(
    standard({ "a.hpp": "#include <print>\nclass A {};\n" }),
    "gnu++23",
  );
  // Used only where the compiler has it
  assert.equal(
    standard({
      "a.hpp": "#if __cplusplus > 202002L\n#include <print>\n#endif\n",
    }),
    "gnu++17",
  );
  assert.equal(
    standard({ ...cppFiles, "clover-library.json": '{"standard":"c++11"}' }),
    "c++11",
  );
  const c = read({
    ...cppFiles,
    "clover-library.json": '{"standard":"c99"}',
  }).library;
  assert.deepEqual([c.cStandard, c.cppStandard], ["c99", "gnu++17"]);
  assert.throws(
    () => read({ "a.h": header, "clover-library.json": '{"standard":"rust"}' }),
    /standard/,
  );
});

test("the main header is found by the name of the library or of its folder", () => {
  const first = (name: string, ...headers: string[]) =>
    sortHeaders(headers, name)[0];
  assert.equal(first("json", "n/a.hpp", "n/json.hpp"), "n/json.hpp");
  assert.equal(first("ada_json", "a.hpp", "n/json.hpp"), "n/json.hpp");
  assert.equal(first("cli11", "CLI/App.hpp", "CLI/CLI.hpp"), "CLI/CLI.hpp");
  assert.equal(
    first("range-v3", "a/b.hpp", "range/v3/all.hpp"),
    "range/v3/all.hpp",
  );
  assert.equal(first("other", "a/b.h", "c.h"), "c.h");
});

test("a C++ library with a header for both languages is for both", () => {
  const both = `#ifdef __cplusplus\nextern "C" {\n#endif\n${header}`;
  const language = (source: string) =>
    read({ "demo.h": source, "demo.cpp": "" }).library.language;
  assert.equal(language(both), undefined);
  assert.equal(language(header), "c++");
  // extern "C" for one function says nothing about the others
  assert.equal(
    read({ "a.h": 'class A {};\nextern "C" void f();\n' }).library.language,
    "c++",
  );
  // Headers in .h that only their includes tell apart
  const reached = (contents: Record<string, string>) =>
    read(contents, "a").library.language;
  assert.equal(reached({ "a.h": "#include <vector>\n" }), "c++");
  assert.equal(
    reached({
      "a.h": '#pragma once\n#include "in/b.h"\n',
      "in/b.h": '#include "c.hpp"\n',
      "in/c.hpp": "",
    }),
    "c++",
  );
  assert.equal(
    reached({
      "a.h": `#ifdef __cplusplus\n#include <cstdio>\n#endif\n${header}`,
      "a.c": "",
    }),
    undefined,
  );
});

test("a project without a manifest: folders, tests and programs", () => {
  const { library } = read({
    "demo-main/README.md":
      "# Demo\n\n[![CI](x.svg)](y)\n\nA **small** library for [demos](x).\n",
    "demo-main/LICENSE": "Permission is hereby granted, free of charge, to",
    "demo-main/include/demo/extra.h": "",
    "demo-main/include/demo.h": header,
    "demo-main/src/demo.c": '#include "demo.h"\n#include "parts.inc"',
    "demo-main/src/parts.inc": "",
    "demo-main/src/tool.c": main,
    "demo-main/tests/test.c": main,
    "demo-main/examples/one.c": '#include "demo.h"\n' + main,
    "demo-main/examples/helper.c": "int helper;",
  });
  assert.deepEqual(library.headers, ["demo.h", "demo/extra.h"]);
  assert.deepEqual(library.sources, ["src/demo.c"]);
  assert.deepEqual(library.examples, ["examples/one.c"]);
  assert.equal(library.description, "A small library for demos.");
  assert.equal(library.license, "MIT");
  assert.ok(library.files.some((file) => file.path === "src/parts.inc"));
  assert.ok(!library.files.some((file) => /tool|test|helper/.test(file.path)));
});

test("includes tell which folders the library's own files use", () => {
  const { library, missing } = read({
    "demo.h": header,
    "core/demo.c":
      '#include "demo.h"\n#include "deep/list.h"\n#include "gone.h"\n#ifdef _WIN32\n#include "win.h"\n#endif\n#include "sqlite3.h"\n#include <string.h>',
    "core/util/deep/list.h": "",
    "core/all.c": '#include "part.c"',
    "core/part.c": "int part;",
  });
  assert.deepEqual(library.includeFolders, [""]);
  assert.deepEqual(library.privateFolders, ["core/util"]);
  assert.deepEqual(missing, ["gone.h"]);
  // part.c is compiled as a part of all.c.
  assert.deepEqual(library.sources, ["core/demo.c", "core/all.c"]);
});

test("a header that replaces one of the C library is not offered", () => {
  const { library } = read({ "string.h": "", "demo.h": header });
  assert.deepEqual(library.headers, ["demo.h"]);
  assert.throws(() => read({ "string.h": "" }), /no header/);
  assert.throws(() => read({ "demo.c": "" }), /no header/);
});

test("a main function behind an #ifdef does not make a file a program", () => {
  assert.ok(isProgram(main));
  assert.ok(isProgram("#ifdef X\n#endif\nint main(int argc, char **argv)\n{"));
  assert.ok(!isProgram("#ifdef TEST\n" + main + "#endif"));
  assert.ok(!isProgram("int main(void);\nint domain(void) {}"));
});

test("an include guard does not make an include conditional", () => {
  const source =
    '#ifndef A_H\n#define A_H\n#include "a.h"\n#if X\n#include <b.h>\n#endif\n#endif\n#include "c.h"';
  assert.deepEqual(
    includesOf(source).map((i) => [i.name, i.conditional]),
    [
      ["a.h", false],
      ["b.h", true],
      ["c.h", false],
    ],
  );
});

test("a manifest decides, and its mistakes are explained", () => {
  const contents = {
    "api/demo.h": header,
    "api/more.h": "",
    "code/a.c": "",
    "code/deep/b.c": "",
    "code/tool.c": main,
  };
  const withManifest = (manifest: object) =>
    read({ ...contents, "clover-library.json": JSON.stringify(manifest) });
  const { library } = withManifest({
    name: "My demo",
    include: ["api"],
    headers: ["more.h"],
    sources: ["code/**/*.c", "code/a.c"].slice(1),
    defines: { FAST: true, SIZE: 64 },
  });
  assert.equal(library.name, "My demo");
  assert.deepEqual(library.headers, ["more.h"]);
  assert.deepEqual(library.sources, ["code/a.c"]);
  assert.deepEqual(library.defines, ["FAST", "SIZE=64"]);
  for (const [manifest, message] of [
    [{ include: ["lib"] }, /"lib" in "include" has no headers/],
    [{ headers: ["other.h"] }, /"other.h" in "headers" is not in/],
    [{ sources: ["src/*.c"] }, /no source file matches "src\/\*\.c"/],
    [{ sources: ["code/*.c"] }, /tool\.c has a main function/],
    [{ defines: { "A B": 1 } }, /"defines" must be/],
    [{ documentation: "javascript:alert(1)" }, /starts with https/],
    [{ name: 4 }, /"name" must be/],
  ] as const)
    assert.throws(() => withManifest(manifest), message);
  assert.throws(() => readManifest("{"), /not valid JSON/);
  assert.throws(() => readManifest("[]"), /must hold an object/);
});

test("patterns match one folder, or all below it", () => {
  assert.ok(matches("src/*.c", "src/a.c"));
  assert.ok(!matches("src/*.c", "src/b/a.c"));
  assert.ok(matches("src/**/*.c", "src/a.c"));
  assert.ok(matches("./src/**/*.c", "src/b/c/a.c"));
  assert.ok(!matches("src/a.c", "src/a_c"));
});

const greet = read(
  {
    "include/greet.h": '#include "greet/types.h"\nint greet(const char *name);',
    "include/greet/types.h": "typedef int mood;",
    "src/greet.c": '#include "greet.h"\n#include "base.h"\n#include <stdio.h>',
  },
  "greet",
).library;
const base = read({ "base.h": "", "base.c": "" }, "base").library;
const single = read(
  {
    "one.h":
      "int one(void);\n#ifdef ONE_IMPLEMENTATION\nint one(void) { return 1; }\n#endif",
    "two.h": "#ifdef TWO_IMPLEMENTATION\n#endif",
  },
  "one",
).library;
const added = [greet, base, single];
const used = (contents: Record<string, string>, ...roots: string[]) =>
  librariesFor(added, files(contents), roots);

test("a program gets the libraries it reaches, and only those", () => {
  assert.deepEqual(used({ "main.c": "#include <stdio.h>" }, "main.c"), []);
  const [first, second, ...rest] = used(
    {
      "src/main.c": '#include "app.h"',
      "src/app.h": "#include <greet.h>",
      // Nothing includes it.
      "unused.h": '#include "one.h"',
    },
    "src/main.c",
  );
  assert.deepEqual(
    [first.name, second.name, rest.length],
    ["greet", "base", 0],
  );
  assert.deepEqual(first.units, [{ path: "src/greet.c" }]);
  assert.deepEqual(first.outside, ["stdio.h"]);
});

test("a header of the workspace wins over a library's", () => {
  const program = { "main.c": '#include "greet.h"' };
  assert.equal(used(program, "main.c").length, 2);
  assert.deepEqual(used({ ...program, "greet.h": "" }, "main.c"), []);
});

test("single-file libraries are compiled by themselves, once", () => {
  const [library] = used({ "a.c": '#include "one.h"' }, "a.c");
  assert.deepEqual(library.units, [
    {
      path: "clover_one_h.c",
      content: '#define ONE_IMPLEMENTATION\n#include "one.h"\n',
    },
  ]);
  const [own] = used(
    { "a.c": '#define ONE_IMPLEMENTATION\n#include "one.h"' },
    "a.c",
  );
  assert.deepEqual(own.units, []);
});

test("a program can hold the code of a header instead of the library", () => {
  const { library } = read({
    "check.h": "#ifdef CHECK_CONFIG_IMPLEMENT\n#endif\n",
    "check.c": '#define CHECK_CONFIG_IMPLEMENT\n#include "check.h"\n',
  });
  const units = (source: string) =>
    librariesFor([library], files({ "a.c": source }), ["a.c"])[0].units;
  assert.equal(units('#include "check.h"').length, 1);
  assert.deepEqual(
    units('#define CHECK_CONFIG_IMPLEMENT_WITH_MAIN\n#include "check.h"'),
    [],
  );
});

test("single-file libraries in C++ are compiled as C++", () => {
  const { library } = read({
    "one.hpp": "class One {};\n#ifdef ONE_IMPLEMENTATION\n#endif\n",
  });
  const [build] = librariesFor(
    [library],
    files({ "a.cpp": '#include "one.hpp"' }),
    ["a.cpp"],
  );
  assert.deepEqual(
    build.units.map((unit) => unit.path),
    ["clover_one_hpp.cpp"],
  );
});

test("the editor reads the parameters of a library's functions", () => {
  const file = newDoc("main.c", '#include "greet.h"\n');
  const found = signatures(file, [...headerDocs(greet), file]);
  assert.deepEqual(found.get("greet"), ["int", [["const char *name", "name"]]]);
});

test("a library comes from a ZIP or a folder of the workspace", async () => {
  const zip = zipSync({
    "demo-main/demo.h": strToU8(header),
    "demo-main/tests/a.h": strToU8(""),
    "demo-main/logo.png": strToU8("png"),
  });
  const found = await fromFiles([new File([zip], "demo-main.zip")]);
  assert.equal(found.name, "demo");
  assert.deepEqual(
    found.files.map((file) => file.path),
    ["demo-main/demo.h"],
  );
  const docs = [newDoc("libs/demo/demo.h", header), newDoc("main.c", main)];
  const { library } = readLibrary(
    fromWorkspace(docs, "libs/demo").files,
    "demo",
  );
  assert.deepEqual(library.headers, ["demo.h"]);
  assert.ok(!mayBelong("demo/.git/a.h"));
});

test("a library comes from one folder of a GitHub repository", async () => {
  const github = new FakeGitHub();
  github.path = "ada/things";
  github.isPrivate = false;
  await github.edit({
    "other.h": "",
    "libs/demo/demo.h": header,
    "libs/demo/tests/a.c": "",
  });
  const address = "https://github.com/ada/things/tree/main/libs/demo/";
  const link = { path: readLink(address)!.path, ...readPlace(address) };
  assert.deepEqual([link.branch, link.folder], ["main", "libs/demo"]);
  const { path, branch, folder } = link;
  const get = (place: string) =>
    fromGitHub(
      { path, branch, folder: place },
      [],
      github.fetch,
      new AbortController().signal,
    );
  const found = await get(folder);
  assert.equal(found.name, "demo");
  assert.deepEqual(found.files, [{ path: "demo.h", content: header }]);
  await assert.rejects(
    get("nothing"),
    /nothing of ada\/things has no C or C\+\+ files/,
  );
});

test("links to a repository, a branch and a file", () => {
  const place = (link: string) => {
    const { branch, folder } = readPlace(link);
    return [branch, folder];
  };
  assert.deepEqual(place("ada/things"), [undefined, ""]);
  assert.deepEqual(place("github.com/ada/things/tree/dev"), ["dev", ""]);
  assert.deepEqual(place("github.com/ada/things/blob/dev/a%20b/c.h#L2"), [
    "dev",
    "a b",
  ]);
});
