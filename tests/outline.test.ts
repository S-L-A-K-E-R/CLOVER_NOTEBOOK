import assert from "node:assert/strict";
import test from "node:test";
import { outlineFunctions } from "../src/editor/outline.ts";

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
