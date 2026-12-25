import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { catalog, catalogOf } from "../src/catalog.ts";
import { checkFiles, checkProgram, parseChecks } from "../src/checks/plan.ts";
import { cHeader } from "../src/cppHeaders.ts";
import { count, reportText, summary } from "../src/checks/report.ts";
import { checkLibrary, type Machine } from "../src/checks/run.ts";
import type { Event } from "../src/runtime/protocol.ts";
import { limitOf, webLimits } from "../src/webLimits.ts";
import { c23Names, isoNames } from "./iso-names.ts";
import { find, libraryNames } from "./library-names.ts";

const file = (header: string) =>
  `src/checks/c/${header.split("/").pop()!.replace(/\.h$/, ".c")}`;
const checksFor = (header: string) =>
  parseChecks(readFileSync(file(header), "utf8")).checks;

test("every library has a check for each of its features", () => {
  for (const { header } of catalog) {
    assert.ok(existsSync(file(header)), `Add ${file(header)}`);
    const checked = new Set(checksFor(header).flatMap((c) => c.names));
    const wanted = isoNames[header] ?? libraryNames[header];
    assert.ok(
      wanted?.length,
      `List the features of ${header} in tests/library-names.ts`,
    );
    const missing = wanted.filter((name) => !checked.has(name));
    assert.deepEqual([...new Set(missing)], [], `${header} lacks checks`);
  }
});

test("everything that C23 added has a check of its own", () => {
  for (const [header, wanted] of Object.entries(c23Names)) {
    const path = `src/checks/c23/${header.replace(/h$/, "c")}`;
    const checked = new Set(
      parseChecks(readFileSync(path, "utf8")).checks.flatMap((c) => c.names),
    );
    const missing = wanted.filter((name) => !checked.has(name));
    assert.deepEqual(missing, [], `${path} lacks checks`);
  }
});

test("every name of the C++ library is used by a check of its header", () => {
  const names: Record<string, Record<string, string>> = JSON.parse(
    readFileSync("src/editor/cppNames.generated.json", "utf8"),
  );
  for (const { header } of catalogOf("c++")) {
    if (header.endsWith(".h") || cHeader(header)) continue;
    const path = "src/checks/cpp/std/" + header + ".cpp";
    assert.ok(existsSync(path), `Add ${path}`);
    const source = readFileSync(path, "utf8");
    const used = new Set(source.match(/\w+/g));
    // Macros in type_traits.cpp add _v and _t.
    const short = (name: string) =>
      header === "type_traits" ? name.replace(/_[vt]$/, "") : name;
    const missing = Object.values(names[header] ?? {})
      .flatMap((list) => list.split(" "))
      .map((name) => name.split("::").pop()!)
      .filter((name) => !used.has(name) && !used.has(short(name)));
    assert.deepEqual([...new Set(missing)], [], `${path} lacks names`);
  }
});

test("check titles are unique and every web limit names real checks", () => {
  const all = (header: string, c23 = false) => {
    const language = header in isoNames || header in libraryNames ? "c" : "c++";
    const known = new Proxy(
      {},
      {
        has: (_, path: string) => existsSync("src/checks/" + path),
      },
    );
    return checkFiles(header, language, known, c23).flatMap(
      (path) => parseChecks(readFileSync("src/checks/" + path, "utf8")).checks,
    );
  };
  for (const { header } of [...catalog, ...catalogOf("c++")]) {
    const titles = all(header, true).map((c) => c.title);
    assert.ok(titles.length, header);
    assert.equal(new Set(titles).size, titles.length, header);
  }
  for (const [header, limits] of Object.entries(webLimits)) {
    const names = new Set(all(header).flatMap((c) => c.names));
    for (const name of limits.flatMap((limit) => limit.names ?? []))
      assert.ok(names.has(name), `${header}: ${name}`);
  }
  assert.match(limitOf("time.h", ["clock"])!, /^Needs C23 or C\+\+/);
  assert.equal(limitOf("time.h", ["clock"], "c", true), undefined);
  assert.equal(limitOf("time.h", ["clock"], "c++"), undefined);
  assert.match(limitOf("stdbit.h", ["any"])!, /^Needs C23 or C\+\+/);
  assert.equal(limitOf("stdbit.h", ["any"], "c++"), undefined);
  assert.equal(limitOf("time.h", ["time"]), undefined);
});

const source = `#include <demo.h>
static int helper;
CHECK("one") { return helper; }
CHECK("two, three") {
    // prints: caf\\u00e9
    // exits: 3
    exit(3);
}
CHECK("one: detail") { return 1; }
`;
test("a check file becomes a program that keeps its line numbers", () => {
  const parsed = parseChecks(source);
  assert.deepEqual(
    parsed.checks.map(({ names, expected }) => ({ names, expected })),
    [
      { names: ["one"], expected: {} },
      { names: ["two", "three"], expected: { prints: "café", exits: 3 } },
      { names: ["one: detail"], expected: {} },
    ],
  );
  const program = checkProgram(parsed, [parsed.checks[2]]).split("\n");
  assert.equal(program[1], '#line 1 "check.c"');
  assert.equal(program[2 + 1], "static int helper;");
  assert.equal(program[2 + 2], "");
  assert.equal(program[2 + 8], "static int clover_check_0(void) { return 1; }");
  assert.throws(() => parseChecks('CHECK("open") {\n'), /Close the check/);
});

// Pretend to compile: a build fails when it contains a `missing` body. Each
// body then says what the program does.
function fakeMachine() {
  const builds: string[] = [];
  const runs: string[] = [];
  const machine: Machine = {
    async compile(code) {
      builds.push(code);
      return code.includes("missing")
        ? { text: "undefined symbol" }
        : { bytes: new TextEncoder().encode(code), text: "" };
    },
    async execute(bytes, [first], receive) {
      runs.push(first);
      const code = new TextDecoder().decode(bytes);
      const output = (text: string) =>
        receive({ type: "output", text, stderr: false }, () => {});
      const bodies = find(code, /clover_check_\d+\(void\) \{ (.*) \}/g);
      for (let i = +first; i < bodies.length; i++) {
        // Split a marker to prove that chunks are joined again.
        output("\x01B");
        output(`${i}\x02`);
        if (bodies[i] === "crash")
          return receive({ type: "failed", message: "unreachable" }, () => {});
        if (bodies[i] === "leave")
          return receive(
            { type: "exit", code: 4, files: [] } as Event,
            () => {},
          );
        output(`\x01E${bodies[i] === "good" ? 1 : 0}\x02`);
      }
      receive({ type: "exit", code: 0, files: [] } as Event, () => {});
    },
  };
  return { machine, builds, runs };
}
const support = { header: "", main: "" };

test("one missing, crashing or exiting feature does not hide the others", async () => {
  const { machine, runs } = fakeMachine();
  const bodies = ["good", "missing", "crash", "good", "leave", "wrong", "good"];
  const results = await checkLibrary(
    "demo.h",
    bodies.map((body, i) => `CHECK("f${i}") { ${body} }`).join("\n"),
    support,
    machine,
  );
  assert.deepEqual(
    results.map((r) => r.status),
    ["works", "broken", "broken", "works", "broken", "broken", "works"],
  );
  assert.equal(results[1].detail, "undefined symbol");
  assert.equal(results[2].detail, "It crashed: unreachable");
  assert.equal(results[4].detail, "It ended the program with code 4.");
  assert.equal(results[5].detail, "It gave a wrong result.");
  assert.ok(runs.length > 3);
});

test("known web limits are warnings, and a broken header is compiled only twice", async () => {
  const { machine, builds } = fakeMachine();
  const limited = await checkLibrary(
    "time.h",
    'CHECK("time") { good }\nCHECK("clock") { missing }',
    support,
    machine,
  );
  assert.deepEqual(
    limited.map((r) => r.status),
    ["works", "unavailable"],
  );
  assert.match(limited[1].detail!, /^Needs C23/);
  builds.length = 0;
  const broken = await checkLibrary(
    "demo.h",
    'missing\nCHECK("a") { good }\nCHECK("b") { good }',
    support,
    machine,
  );
  assert.equal(builds.length, 2);
  assert.deepEqual(
    broken.map((r) => r.status),
    ["broken", "broken"],
  );
});

test("names that C23 removed are not checked there", async () => {
  const { machine } = fakeMachine();
  const removed = `CHECK("old") {
    // removed: c23
    gone();
}
CHECK("kept") { good }`;
  for (const c23 of [false, true]) {
    const results = await checkLibrary(
      "demo.h",
      removed,
      support,
      machine,
      "c",
      c23,
    );
    assert.equal(results.length, c23 ? 1 : 2);
  }
});

test("reports count features and list every result", () => {
  const results = [
    { title: "a, b", names: ["a", "b"], status: "works" as const },
    { title: "c", names: ["c"], status: "unavailable" as const, detail: "No." },
  ];
  assert.equal(summary(count(results)), "2 working · 1 not available");
  assert.match(
    reportText([{ header: "demo.h", results }], "c++"),
    /^Library check in C\+\+ · .*\n\ndemo\.h · .*\n  WORKS  a, b\n  NOT AVAILABLE  c\n    No\./,
  );
});
