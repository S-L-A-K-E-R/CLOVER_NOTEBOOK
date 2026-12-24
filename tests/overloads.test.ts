import { test } from "node:test";
import assert from "node:assert/strict";
import { cppLanguage } from "@codemirror/lang-cpp";
import {
  argumentsAt,
  OverloadHelp,
  parameterName,
  readOverloads,
  withDefaults,
} from "../src/editor/overloads.ts";

// "|" is the caret.
function at(code: string, onName = false) {
  const pos = code.indexOf("|");
  const source = code.replace("|", "");
  const found = argumentsAt(
    cppLanguage.parser.parse(source),
    source,
    pos,
    onName,
  );
  return (
    found && {
      callee: found.callee,
      active: found.active,
      count: found.starts.length,
      plain: found.plain,
    }
  );
}

test("the call around the caret, finished or not", () => {
  const call = (
    callee: string,
    active: number,
    count: number,
    plain = true,
  ) => ({
    callee,
    active,
    count,
    plain,
  });
  const cases: [string, ReturnType<typeof call> | undefined][] = [
    ["int main() { big(1, |); }", call("big", 1, 2)],
    ["int main() { big(1, |", call("big", 1, 2)],
    ["int main() { s.replace(|, 2, x); }", call("replace", 0, 3, false)],
    ["int main() { std::sort(a.begin(), |", call("sort", 1, 2)],
    ["int main() { std::string text(5, |); }", call("text", 1, 2)],
    ["int main() { Point p{1, |}; }", call("p", 1, 2)],
    ["int main() { big<int>(1, |); }", call("big", 1, 2)],
    ["int main() { big(make<int, 4>(), |); }", call("big", 1, 2)],
    ['int main() { big("a,b(", |); }', call("big", 1, 2)],
    ["int main() { big(',', /* ( , */ |); }", call("big", 1, 2)],
    ["int main() { big({1, 2}, f(3, 4), |); }", call("big", 2, 3)],
    ["int main() { big(1, (2 + |)); }", call("big", 1, 2)],
    ["int main() { list[0](1, |); }", call("", 1, 2, false)],
    ["int main() { big([](int a) { return |; }); }", undefined],
    ["int main() { if (|) {} }", undefined],
    ["int main() { big(1); | }", undefined],
    ["int main() { | }", undefined],
    ["struct Point { | };", undefined],
  ];
  for (const [code, expected] of cases)
    assert.deepEqual(at(code), expected, code);
  assert.deepEqual(at("int main() { b|ig(1, 2); }", true), call("big", -1, 2));
  assert.equal(at("int main() { b|ig(1, 2); }"), undefined);
});

const overloads = `OVERLOAD: [#std::string &#]replace(<#size_type pos#>, size_type n1, const value_type * _Nonnull s)
OVERLOAD: [#void#]go(<#const std::__1::map<int, long> &m#>)
OVERLOAD: P{<#int x#>}
OVERLOAD: P{<#P &&#>}
OVERLOAD: vector()
OVERLOAD: [#void#]operator()(int k, <#void (*done)(int, int)#>)
PREFERRED-TYPE: int
`;
test("Clang's overloads, with the defaults from the name", () => {
  const read = readOverloads(overloads);
  assert.deepEqual(
    read.map(({ name, result, parameters }) => [name, result, parameters]),
    [
      [
        "replace",
        "std::string &",
        [
          ["size_type pos", "pos"],
          ["size_type n1", "n1"],
          ["const value_type *s", "s"],
        ],
      ],
      ["go", "void", [["const std::map<int, long> &m", "m"]]],
      ["P", "", [["int x", "x"]]],
      ["P", "", [["P &&", ""]]],
      ["vector", "", []],
      [
        "operator()",
        "void",
        [
          ["int k", "k"],
          ["void (*done)(int, int)", "done"],
        ],
      ],
    ],
  );
  const [first] = withDefaults(
    readOverloads("OVERLOAD: [#int#]stoi(<#const string &str#>)"),
    "COMPLETION: stoi : [#int#]stoi(<#const wstring &str#>)\nCOMPLETION: stoi : [#int#]stoi(<#const string &str#>{#, <#size_t *idx = nullptr#>{#, <#int base = 10#>#}#})[# const#]\n",
    "stoi",
  );
  assert.deepEqual(first.parameters, [
    ["const string &str", "str"],
    ["size_t *idx = nullptr", "idx"],
    ["int base = 10", "base"],
  ]);
});

test("names of parameters", () => {
  for (const [text, name] of [
    ["int", ""],
    ["unsigned int", ""],
    ["const Shape &", ""],
    ["const Shape", ""],
    ["const Shape &s", "s"],
    ["int (&values)[4]", "values"],
    ["int values[4]", "values"],
    ["Args &&...args", "args"],
    ["double y = f(a, b)", "y"],
    ["std::string", ""],
  ])
    assert.equal(parameterName(text), name, text);
});

test("asks once for each argument and keeps the last answer meanwhile", async () => {
  const help = new OverloadHelp();
  const asked: number[] = [];
  const ask = async (source: string, offset: number) => {
    asked.push(offset);
    return offset === source.indexOf("f(")
      ? "COMPLETION: f : [#int#]f(<#int a#>{#, <#int b = 2#>#})"
      : "OVERLOAD: [#int#]f(<#int a#>)";
  };
  const look = (code: string) => {
    const pos = code.indexOf("|");
    const source = code.replace("|", "");
    const call = argumentsAt(cppLanguage.parser.parse(source), source, pos)!;
    return new Promise<void>((resolve) => {
      now = help.at(source, call, call.active, "file", ask, resolve);
      if (now.length && asked.length === 3) resolve();
    });
  };
  let now: ReturnType<typeof help.at> = [];
  await look("int x = f(|");
  assert.equal(now.length, 0);
  await look("int x = f(1, |");
  assert.equal(now[0].parameters.length, 2);
  assert.deepEqual(asked, [10, 8, 12]);
  await look("int x = f(1, 23|");
  assert.deepEqual(asked, [10, 8, 12]);
});
