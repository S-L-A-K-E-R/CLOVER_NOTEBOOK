import { test } from "node:test";
import assert from "node:assert/strict";
import { withOwnLocals } from "../src/runtime/threads.ts";

const text = (value: string) => [value.length, ...Buffer.from(value)];
/** A program with two numbers, the second one under this name. */
const program = (name: string) => {
  const exported = [1, ...text(name), 3, 1];
  // prettier-ignore
  return new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0,
    // The first takes three bytes, i32.const 65536.
    6, 13, 2, 127, 0, 0x41, 0x80, 0x80, 0x04, 0x0b, 127, 0, 0x41, 7, 0x0b,
    7, exported.length, ...exported,
  ]);
};
const place = (bytes: Uint8Array<ArrayBuffer>, name: string) =>
  new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports[
    name
  ] as WebAssembly.Global<"i32">;

test("the place of thread_local variables becomes one that can change", () => {
  const before = program("__tls_base");
  assert.throws(() => (place(before, "__tls_base").value = 9));
  const base = place(withOwnLocals(before), "__tls_base");
  assert.equal(base.value, 7);
  base.value = 9;
  assert.equal(base.value, 9);
  // The bytes that came in are saved with the build and stay the same.
  assert.throws(() => (place(before, "__tls_base").value = 9));
});

test("a program without such variables is not changed", () => {
  const bytes = program("other");
  assert.equal(withOwnLocals(bytes), bytes);
});
