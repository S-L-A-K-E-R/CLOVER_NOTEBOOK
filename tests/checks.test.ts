import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { catalog } from "../src/catalog.ts";
import { checkProgram, parseChecks } from "../src/checks/plan.ts";
import { count, reportText, summary } from "../src/checks/report.ts";
import { checkLibrary, type Machine } from "../src/checks/run.ts";
import type { Event } from "../src/runtime/protocol.ts";
import { limitOf, webLimits } from "../src/webLimits.ts";
import { isoNames } from "./iso-names.ts";

const file = (header: string) =>
  `src/checks/c/${header.split("/").pop()!.replace(/\.h$/, ".c")}`;
const checksFor = (header: string) =>
  parseChecks(readFileSync(file(header), "utf8")).checks;
const read = (path: string) => readFileSync(path, "utf8");
const find = (source: string, pattern: RegExp) =>
  [...source.matchAll(pattern)].map((match) => match[1]);

// The public names of the other libraries, read from their headers.
const libraryNames: Record<string, string[]> = {
  "SDL3/SDL.h": [
    ...find(read("src/headers/SDL.h"), /\b(SDL_[A-Za-z]\w*)/g).filter(
      (name) => !name.startsWith("SDL_IMPORT"),
    ),
    ...find(read("src/headers/SDL.h"), /^typedef uint\w+ (Uint\d+);/gm),
  ],
  "stats.h": find(read("src/headers/stats.h"), /\b(stats_\w+|Stats)\b/g),
  "plot.h": ["plot"],
  "raylib.h": [
    ...find(read("src/headers/raylib.h"), /^CL_IMPORT\((\w+)\)/gm),
    ...find(read("src/headers/raylib.h"), /^static inline \w+ ([A-Z]\w+)\(/gm),
    ...find(read("src/headers/raylib.h"), /^#define (\w+) \(\(Color\)/gm),
    ...find(read("src/headers/raylib.h"), /\b(KEY_\w+|MOUSE_\w+)/g),
    ...find(read("src/headers/raylib.h"), /^typedef struct (\w+)/gm),
  ].filter((name) => name && name !== "canvas"),
  "raymath.h": [
    ...find(read("src/vendor/raymath.h"), /^RMAPI \w+ (\w+)\(/gm),
    ...find(read("src/vendor/raymath.h"), /^typedef struct (\w+)/gm),
    "Quaternion",
    "MatrixToFloat",
    "Vector3ToFloat",
  ],
  "cJSON.h": [
    ...find(read("src/vendor/cJSON.h"), /^CJSON_PUBLIC\([^)]+\) (\w+)\(/gm),
    ...find(read("src/vendor/cJSON.h"), /^#define (cJSON_[A-Z]\w+)/gm),
    ...find(
      read("src/vendor/cJSON.h"),
      /^#define (CJSON_\w+(?:LIMIT|M\w+R|PATCH))/gm,
    ),
    "cJSON",
    "cJSON_Hooks",
  ],
  "stb_ds.h": find(
    read("src/vendor/stb_ds.h"),
    /^#define ((?:arr|hm|sh|str)\w+)\s+stbds_/gm,
  ),
};

test("every library has a check for each of its features", () => {
  for (const { header } of catalog) {
    assert.ok(existsSync(file(header)), `Add ${file(header)}`);
    const checked = new Set(checksFor(header).flatMap((c) => c.names));
    const wanted = isoNames[header] ?? libraryNames[header];
    assert.ok(wanted?.length, `List the features of ${header}`);
    const missing = wanted.filter((name) => !checked.has(name));
    assert.deepEqual([...new Set(missing)], [], `${header} lacks checks`);
  }
});

test("check titles are unique and every web limit names real checks", () => {
  for (const { header } of catalog) {
    const titles = checksFor(header).map((c) => c.title);
    assert.equal(new Set(titles).size, titles.length, header);
  }
  for (const [header, limits] of Object.entries(webLimits)) {
    const names = new Set(checksFor(header).flatMap((c) => c.names));
    for (const name of limits.flatMap((limit) => limit.names ?? []))
      assert.ok(names.has(name), `${header}: ${name}`);
  }
  assert.match(limitOf("time.h", ["clock"])!, /^Not available on the web/);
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
  assert.equal(program[1], "#line 1");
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
  assert.match(limited[1].detail!, /timespec_get/);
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

test("reports count features and list every result", () => {
  const results = [
    { title: "a, b", names: ["a", "b"], status: "works" as const },
    { title: "c", names: ["c"], status: "unavailable" as const, detail: "No." },
  ];
  assert.equal(summary(count(results)), "2 working · 1 not available");
  assert.match(
    reportText([{ header: "demo.h", results }]),
    /demo\.h · .*\n  WORKS  a, b\n  NOT AVAILABLE  c\n    No\./,
  );
});
