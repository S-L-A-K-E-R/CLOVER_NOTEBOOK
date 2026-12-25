import { test } from "node:test";
import assert from "node:assert/strict";
import { programFrames } from "../src/runtime/stackTrace.ts";

const expected = ["area(int)", "std::vector<int>::at(unsigned long)", "main"];
const names = (stack: string) => programFrames(stack).map(({ name }) => name);

test("the active functions are read from what each browser writes", () => {
  const chrome = `Error
    at frames (http://localhost/assets/run.worker.js:1:200)
    at a.wasm.area(int) (wasm://wasm/a.wasm-1a2b3c4d:wasm-function[42]:0x1f3)
    at std::vector<int>::at(unsigned long) (wasm://wasm/1a2b3c4d:wasm-function[7]:0x20)
    at __original_main (wasm://wasm/1a2b3c4d:wasm-function[9]:0x44)
    at __main_void (wasm://wasm/1a2b3c4d:wasm-function[10]:0x50)
    at _start (wasm://wasm/1a2b3c4d:wasm-function[11]:0x60)`;
  assert.deepEqual(names(chrome), expected);
  assert.equal(programFrames(chrome)[0].address, 0x1f3);

  const firefox = `frames@http://localhost/assets/run.worker.js:1:200
area(int)@http://localhost/assets/run.worker.js line 1 > WebAssembly.compile:wasm-function[42]:0x1f3
std::vector<int>::at(unsigned long)@http://localhost/assets/run.worker.js:wasm-function[7]:0x20
__original_main@http://localhost/assets/run.worker.js:wasm-function[9]:0x44
_start@http://localhost/assets/run.worker.js:wasm-function[11]:0x60`;
  assert.deepEqual(names(firefox), expected);

  const safari = `frames@http://localhost/assets/run.worker.js:1:200
wasm-stub@[wasm code]
<?>.wasm-function[area(int)]@[wasm code]
<?>.wasm-function[std::vector<int>::at(unsigned long)]@[wasm code]
<?>.wasm-function[__original_main]@[wasm code]
<?>.wasm-function[_start]@[wasm code]`;
  assert.deepEqual(names(safari), expected);
});

test("functions without a name are numbered, and other text is left out", () => {
  assert.deepEqual(
    names("Error: x\n    at wasm://wasm/1a2b3c4d:wasm-function[5]:0x20"),
    ["function 5"],
  );
  assert.deepEqual(names("Error: x\n    at run (worker.js:1:2)"), []);
});
