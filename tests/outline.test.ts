import assert from "node:assert/strict";
import test from "node:test";
import { outlineFunctions, outlineHeadings } from "../src/editor/outline.ts";

test("the outline lists every definition and nothing else", () => {
  const source = `#include <stdio.h>
int declared(int a);
int one(void) { return 1; }
static inline const char *
name(int first,
     int second)
{
    if (first) {
        return "a";
    } else if (second) {
        return "b";
    }
    while (first) {
    }
    return "";
}
#ifdef DEBUG
void debug(void) {}
#endif
int (*pick(int n))(int) { return 0; }
typedef struct { int x; } Point;
Point origin(void) { return (Point){0}; }
int main(int argc, char **argv) { printf("%d", one());
return 0; }
`;
  assert.deepEqual(
    outlineFunctions(source).map(({ name, line }) => `${name}:${line}`),
    ["one:3", "name:5", "debug:18", "pick:20", "origin:22", "main:23"],
  );
  assert.deepEqual(outlineFunctions(""), []);
});

test("the outline follows edits, whatever file came before", () => {
  const body = "int first(void) {\n  return 1;\n}\nint second(void) {\n}\n";
  const names = (source: string) =>
    outlineFunctions(source).map(({ name, line }) => `${name}:${line}`);
  assert.deepEqual(names(body), ["first:1", "second:4"]);
  assert.deepEqual(names("\n" + body), ["first:2", "second:5"]);
  assert.deepEqual(names(body.replace("second", "other")), [
    "first:1",
    "other:4",
  ]);
  assert.deepEqual(names(body.replace("}\nint second", "\nint second")), [
    "first:1",
  ]);
  assert.deepEqual(names("void alone(void) {}"), ["alone:1"]);
  assert.deepEqual(names(body + body), [
    "first:1",
    "second:4",
    "first:6",
    "second:9",
  ]);
});

test("the outline of Markdown lists its headings, not its words", () => {
  const source = `---
title: Guide
---
# A **bold** \`code\` [link](https://example.com) title ##

Call it (once) and this {is} text.

\`\`\`md
# Not a heading
\`\`\`

Set *it* up
---

> # Quoted

### Again
### Again
`;
  assert.deepEqual(outlineHeadings(source), [
    { text: "A bold code link title", level: 1, line: 4, repeat: 0 },
    { text: "Set it up", level: 2, line: 12, repeat: 0 },
    { text: "Again", level: 3, line: 17, repeat: 0 },
    { text: "Again", level: 3, line: 18, repeat: 1 },
  ]);
  // Going back to C must not reuse what Markdown left behind.
  assert.deepEqual(outlineFunctions("int f(void) {}\n"), [
    { name: "f", line: 1 },
  ]);
  assert.deepEqual(outlineHeadings("No headings (here)\n"), []);
});
