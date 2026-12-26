import assert from "node:assert/strict";
import { after, before, test } from "node:test";
// @ts-expect-error The package has no types for this part.
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import {
  checkedCompile,
  checkedLink,
  checkedMemory,
  checksObject,
} from "../src/runtime/checkedBuild.ts";
import { execute } from "../src/runtime/execute.ts";
import { ProgramMistake } from "../src/runtime/mistakes.ts";
import type { Event } from "../src/runtime/protocol.ts";
import { compileObject } from "../scripts/run-objects.mjs";

// Runs C programs with checks, as the compiler worker builds them.
let toolchain: Awaited<ReturnType<typeof createToolchain>>;
before(async () => {
  const object = await compileObject("checks");
  toolchain = await createToolchain();
  const { runtime } = toolchain;
  const run = runtime.run.bind(runtime);
  runtime.run = (module: unknown, out: unknown, ...args: string[]) =>
    args[0] === "wasm-ld"
      ? run(module, out, ...args, checksObject, ...checkedLink)
      : run(module, out, ...args);
  await runtime.ready;
  runtime.memfs.addFile(checksObject, object);
});
after(() => toolchain.dispose());

async function run(code: string, input: string[] = []) {
  const { raw, error, result } = await toolchain.captureCompilerOutput(() =>
    toolchain.runtime.compileArtifact(code, {
      language: "C",
      fileName: "main.c",
      maxWasmMemoryBytes: checkedMemory,
      workspaceFiles: [],
      compileArgs: ["-fgnuc-version=4.2.1", "-std=c17", ...checkedCompile],
    }),
  );
  if (error) throw Error(raw);
  let output = "";
  let end: Extract<Event, { type: "exit" }> | undefined;
  const answers = [...input];
  try {
    await execute(
      {
        fileName: "main.c",
        bytes: new Uint8Array(result.bytes),
        args: [],
        files: [],
        bridge: "",
        checked: true,
      },
      {
        async: false,
        exchange: () => ({ input: answers.shift() ?? null }),
        send(event) {
          if (event.type === "output") output += event.text;
          if (event.type === "exit") end = event;
        },
      },
    );
  } catch (mistake) {
    if (!(mistake instanceof ProgramMistake)) throw mistake;
    return { output, mistake };
  }
  return { output, code: end?.code, leaks: end?.leaks };
}

const main = (body: string, before = "") =>
  `#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <limits.h>\n${before.replaceAll("\n", " ")}\nint main(int argc, char **argv) {\n${body}\n}\n`;

// Each says what is wrong and that it is in the first line of main, unless it
// names another one.
const mistakes: [
  string,
  string,
  RegExp,
  { before?: string; line?: number; input?: string[] }?,
][] = [
  [
    "index",
    "int a[4] = {0}; return a[argc + 3];",
    /^Index 4 is outside of the array, which is int\[4\]\.$/,
  ],
  [
    "negative index",
    "int a[4] = {0}; return a[argc - 2];",
    /^Index -1 is outside/,
  ],
  [
    "int",
    "int x = INT_MAX; x += argc; return x;",
    /^2147483647 \+ 1 does not fit in int\.$/,
  ],
  [
    "long long",
    "long long x = LLONG_MIN; x -= argc; return x > 0;",
    /^-9223372036854775808 - 1 does not fit in long long\.$/,
  ],
  [
    "negation",
    "int x = INT_MIN + argc - 1; return -x > 0;",
    /^-\(-2147483648\) does not fit in int\.$/,
  ],
  ["division", "return 5 / (argc - 1);", /^Division by zero\.$/],
  [
    "shift",
    "return 1 << (argc + 31);",
    /^Shifted by 32 bits, but int only allows 0 to 31\.$/,
  ],
  [
    "float",
    "double d = argc * 1e20; int x = d; return x > 0;",
    /^1e\+?20|100000000000000000000 does not fit in int\.$/,
  ],
  [
    "null",
    "int *p = argc > 9 ? &argc : NULL; return *p;",
    /^Used a null pointer to int\.$/,
  ],
  [
    "null member",
    "struct S { int a, b; } *p = argc > 9 ? malloc(8) : NULL; p->b = 1; return 0;",
    /null pointer/,
  ],
  [
    "bytes after malloc",
    "int *p = malloc(3 * sizeof *p); p[argc + 2] = 7; free(p); return 0;",
    /^Wrote to byte 12 of allocated memory, which has bytes 0 to 11\.$/,
  ],
  [
    "odd size",
    "char *p = malloc(5); p[argc + 4] = 7; free(p); return 0;",
    /^Wrote to byte 5 of allocated memory, which has bytes 0 to 4\.$/,
  ],
  [
    "before malloc",
    "char *p = malloc(5); int c = p[argc - 2]; free(p); return c;",
    /^Read byte -1 of allocated memory/,
  ],
  [
    "after free",
    "int *p = calloc(1, 4); free(p); return *p;",
    /^Read memory that was already freed\.$/,
  ],
  [
    "write after free",
    "int *p = calloc(1, 4); free(p); *p = 1; return 0;",
    /^Wrote to memory that was already freed\.$/,
  ],
  [
    "freed twice",
    "int *p = malloc(4); free(p); free(p); return 0;",
    /^Freed the same memory twice\.$/,
  ],
  [
    "free of a variable",
    "int x = 0, *p = &x; free(p); return x;",
    /^Only the address that malloc/,
  ],
  [
    "free of the middle",
    "char *p = malloc(9); free(p + 1); return 0;",
    /^Only the address that malloc/,
  ],
  [
    "old pointer after realloc",
    "char *p = calloc(1, 4), *q = realloc(p, 99); int c = p[0]; free(q); return c;",
    /already freed/,
  ],
  [
    "variable through a pointer",
    "int list[3] = {0}; fill(list, 3 + argc); return list[0];",
    /^Wrote to byte 12 of list, which has bytes 0 to 11\.$/,
    {
      before:
        "void fill(int *p, int n) { for (int i = 0; i < n; i++) p[i] = i; }",
      line: 5,
    },
  ],
  [
    "global through a pointer",
    "int *p = table; return p[argc + 3];",
    /^Read byte 16 of table, which has bytes 0 to 15\.$/,
    { before: "int table[4] = {1, 2, 3, 4};" },
  ],
  [
    "end of a block",
    "int *p; { int x = argc; p = &x; } return *p;",
    /^Used x after the end of the block that it belongs to\.$/,
  ],
  [
    "strcpy",
    'char *p = malloc(4); strcpy(p, "clover"); free(p); return 0;',
    /^Wrote to byte 4 of allocated memory/,
  ],
  [
    "text without an end",
    "char a[3] = {'a', 'b', 'c'}; return strlen(a);",
    /^Read byte 3 of a, which has bytes 0 to 2\.$/,
  ],
  [
    "memcpy",
    "char a[4], b[9] = {0}; memcpy(a, b, 8 + argc); return a[0];",
    /^Wrote to byte 4 of a,/,
  ],
  [
    "memcpy that overlaps",
    "char a[9] = {0}; memcpy(a + 1, a, 3 + argc); return a[0];",
    /^Copied between two places that overlap/,
  ],
  [
    "sprintf",
    'char a[4]; sprintf(a, "%d", 12345 * argc); return a[0];',
    /^Wrote to byte 4 of a,/,
  ],
  [
    "snprintf with a wrong size",
    'char a[4]; snprintf(a, 9, "%d", 12345 * argc); return a[0];',
    /^Wrote to byte 4 of a,/,
  ],
  [
    "scanf",
    'char name[5]; scanf("%s", name); return name[0];',
    /^Wrote to byte 5 of name,/,
    { input: ["clover"] },
  ],
  [
    "fgets",
    "char a[4]; fgets(a, 9, stdin); return a[0];",
    /^Wrote to byte 4 of a,/,
    { input: ["clover"] },
  ],
  [
    "variable array",
    "int n = argc - 1; int a[n]; return sizeof a;",
    /^The size of an array must be positive, but it is 0\.$/,
  ],
  [
    "wild pointer",
    "int *p = (int *)0x7ffffff0; return p[argc];",
    /^Invalid memory access in main/,
  ],
  [
    "recursion",
    "return down(argc);",
    /^Out of stack space/,
    { before: "int down(int n) { return down(n + 1) + 1; }", line: 5 },
  ],
  ["abort", "abort();", /abort\(\)/],
];
for (const [name, body, message, { before, line = 7, input } = {}] of mistakes)
  test(`a run with checks finds: ${name}`, async () => {
    const { mistake, output } = await run(main(body, before), input);
    assert.ok(mistake, `no mistake found, output: ${output}`);
    assert.match(mistake.message, message);
    const [first] = mistake.problems;
    assert.equal(first?.severity, "error");
    assert.equal(first.message, mistake.message);
    assert.deepEqual([first.file, first.line], ["main.c", line]);
  });

// Programs that do nothing wrong must run as usual.
const correct: [
  string,
  string,
  string,
  { before?: string; input?: string[] }?,
][] = [
  [
    "text",
    'char a[40], *b = strdup("clo"); b = realloc(b, 20); strcat(b, "ver"); strcpy(a, b); a[0] = \'C\'; sprintf(a + 6, " %s %.2f %lld", b, 1.5, 1LL << 40); puts(a); free(b); return 0;',
    "Clover clover 1.50 1099511627776\n",
  ],
  [
    "input",
    'char a[7], b[4], c; int n; double d; int r = scanf("%6s %d%c%3[a-z] %lf", a, &n, &c, b, &d); printf("%d %s %d %s %.1f\\n", r, a, n, b, d); return 0;',
    "5 clover 12 abc 2.5\n",
    { input: ["clover 12-abc 2.5"] },
  ],
  [
    "lines",
    'char line[64]; int n = 0; while (fgets(line, sizeof line, stdin)) n += strlen(line); printf("%d\\n", n); return 0;',
    "9\n",
    { input: ["one", "four"] },
  ],
  [
    "unsigned numbers",
    'unsigned x = 0; x--; printf("%u %u\\n", x, x * 3u); return 0;',
    "4294967295 4294967293\n",
  ],
  [
    "sorting",
    'int a[] = {3, 1, 2}; qsort(a, 3, sizeof *a, compare); printf("%d%d%d\\n", a[0], a[1], a[2]); return 0;',
    "123\n",
    {
      before:
        "int compare(const void *a, const void *b) { return *(int *)a - *(int *)b; }",
    },
  ],
  [
    "recursion",
    'printf("%d\\n", down(5000)); return 0;',
    "5000\n",
    {
      before:
        "int down(int n) { int here[4] = {n}; return n ? down(n - 1) + 1 : here[0]; }",
    },
  ],
  [
    "a file",
    'FILE *f = fopen("a.txt", "w"); fprintf(f, "%d\\n", 42); fclose(f); f = fopen("a.txt", "r"); char a[8]; fread(a, 1, 3, f); a[2] = 0; puts(a); fclose(f); return 0;',
    "42\n",
  ],
  [
    "much memory",
    'long sum = 0; for (int i = 0; i < 2000; i++) { char *p = malloc(100000); p[99999] = 1; sum += p[99999]; free(p); } printf("%ld\\n", sum); return 0;',
    "2000\n",
  ],
];
for (const [name, body, expected, { before, input } = {}] of correct)
  test(`a run with checks leaves alone: ${name}`, async () => {
    const { mistake, output, code, leaks } = await run(
      main(body, before),
      input,
    );
    assert.equal(mistake?.message, undefined);
    assert.equal(output, expected);
    assert.equal(code, 0);
    assert.deepEqual(leaks, []);
  });

test("a run with checks says which memory was never freed", async () => {
  const list = `#include <stdlib.h>
struct node { struct node *next; } *kept;
static struct node *add(struct node *next) {
  struct node *node = malloc(sizeof *node);
  node->next = next;
  return node;
}
int main(void) {
  kept = add(add(NULL));
  struct node *lost = add(add(add(NULL)));
  char *text = malloc(100);
  free(malloc(3));
  return 0;
}
`;
  const { leaks } = await run(list);
  assert.deepEqual(
    leaks?.map(({ line, message }) => [line, message]),
    [
      [4, "Memory allocated here was never freed. Blocks: 1, bytes: 4."],
      [11, "Memory allocated here was never freed. Blocks: 1, bytes: 100."],
    ],
  );
  // exit() leaves the variables of main in use.
  const left = await run(list.replace("return 0", "exit(*text * 0)"));
  assert.deepEqual(left.leaks, []);
});

test("a mistake with freed memory names all the places", async () => {
  const { mistake } = await run(`#include <stdlib.h>
static int *make(void) {
  return malloc(4);
}
static void drop(int *p) {
  free(p);
}
static int use(int *p) {
  return p[0];
}
int main(void) {
  int *p = make();
  drop(p);
  return use(p);
}
`);
  assert.deepEqual(
    mistake?.problems.map(({ line, severity, message }) => [
      line,
      severity,
      message,
    ]),
    [
      [9, "error", "Read memory that was already freed."],
      [6, "note", "The memory was freed here."],
      [3, "note", "The memory was allocated here."],
      [14, "note", "Called from main()"],
    ],
  );
});
