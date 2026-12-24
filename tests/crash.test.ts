import assert from "node:assert/strict";
import test from "node:test";
import { explainCrash } from "../src/runtime/crash.ts";

function crash(message: string, ...stack: string[]) {
  const error = new WebAssembly.RuntimeError(message);
  error.stack = stack.join("\n");
  return error;
}
const chrome = (name: string) =>
  `    at t.wasm.${name} (wasm://wasm/t.wasm-0005811a:wasm-function[10]:0x293)`;

test("a file without main says so", () => {
  assert.match(
    explainCrash(crash("unreachable", chrome("undefined_weak:main"))),
    /no main function/,
  );
});

test("crashes are explained in the words of C", () => {
  const cases = [
    ["memory access out of bounds", "Invalid memory access in grow()"],
    ["index out of bounds", "Invalid memory access in grow()"],
    ["divide by zero", "Division by zero in grow()"],
    ["integer divide by zero", "Division by zero in grow()"],
    [
      "null function or function signature mismatch",
      "Invalid function pointer",
    ],
    ["unreachable", "should be impossible in grow()"],
    ["something new", "The program crashed in grow(): something new"],
  ];
  for (const [message, expected] of cases)
    assert.ok(
      explainCrash(crash(message, chrome("grow"))).includes(expected),
      message,
    );
  assert.match(
    explainCrash(crash("unreachable", chrome("abort"))),
    /abort\(\)/,
  );
});

test("the function is found in the stack of every browser", () => {
  for (const line of [
    chrome("grow"),
    "    at grow (wasm://wasm/0005811a:wasm-function[10]:0x293)",
    "grow@http://localhost/run.worker.js:wasm-function[10]:0x293",
    "<?>.wasm-function[grow]@[wasm code]",
  ])
    assert.match(
      explainCrash(crash("out of bounds", line)),
      / in grow\(\)/,
      line,
    );
  // Without names, or in the hidden main of a notebook, no function is named.
  const numbered = "    at wasm://wasm/0005811a:wasm-function[10]:0x293";
  assert.match(explainCrash(crash("out of bounds", numbered)), /access\./);
  const main = crash("out of bounds", chrome("__original_main"));
  assert.match(explainCrash(main), / in main\(\)/);
  assert.match(explainCrash(main, true), /access\./);
});

test("endless recursion is told apart from a bad pointer", () => {
  const deep = crash(
    "memory access out of bounds",
    ...Array(10).fill(chrome("f")),
  );
  assert.match(explainCrash(deep), /Out of stack space in f\(\)/);
  assert.match(
    explainCrash(RangeError("Maximum call stack size exceeded")),
    /Out of stack space/,
  );
});

test("Clover's own errors keep their message", () => {
  assert.equal(
    explainCrash(Error("Frame exceeds 30,000 primitives.")),
    "Frame exceeds 30,000 primitives.",
  );
  assert.equal(explainCrash("text"), "text");
});

test("crashes of C++ name the function without its types", () => {
  const names: [string, string][] = [
    ["List::add(int, char const*)", "List::add()"],
    [
      "int geo::big<std::__2::vector<int, std::__2::allocator<int>>>(int)",
      "geo::big()",
    ],
    ["(anonymous namespace)::help()", "(anonymous namespace)::help()"],
  ];
  for (const [name, shown] of names)
    for (const line of [
      chrome(name),
      `t.wasm.${name}@http://localhost/run.worker.js:wasm-function[10]:0x293`,
      `<?>.wasm-function[${name}]@[wasm code]`,
    ])
      assert.ok(
        explainCrash(crash("memory access out of bounds", line)).includes(
          "in " + shown,
        ),
        line,
      );
  // The library's own functions say little about the mistake.
  assert.match(
    explainCrash(
      crash(
        "memory access out of bounds",
        chrome("std::__2::vector<int, std::__2::allocator<int>>::size() const"),
        chrome("count(int)"),
      ),
    ),
    /in count\(\)/,
  );
  assert.match(
    explainCrash(
      crash(
        "unreachable",
        chrome("abort"),
        chrome("explain()"),
        chrome("std::__terminate(void (*)())"),
      ),
    ),
    /nothing caught an exception/,
  );
});
