import assert from "node:assert/strict";
import test from "node:test";
import {
  maxDepth,
  maxValues,
  openPaths,
  parseJson,
  visibleRows,
  type JsonNode,
} from "../src/json.ts";

function root(source: string) {
  const result = parseJson(source);
  assert.ok("root" in result, JSON.stringify(result));
  return result.root;
}
const plain = (node: JsonNode): unknown =>
  node.type === "object"
    ? node.children!.map((child) => [child.key, plain(child)])
    : node.type === "array"
      ? node.children!.map(plain)
      : node.text;

test("keep numbers, escapes, order and repeated names as written", () => {
  const source = String.raw`{
  "id": 9007199254740993, "ratio": 1.50e+3, "2": "a\n\u00e9", "1": [true, null, -0],
  "id": {}, "list": []
}`;
  const tree = root(source);
  assert.deepEqual(plain(tree), [
    ['"id"', "9007199254740993"],
    ['"ratio"', "1.50e+3"],
    ['"2"', String.raw`"a\n\u00e9"`],
    ['"1"', ["true", "null", "-0"]],
    ['"id"', []],
    ['"list"', []],
  ]);
  const { offset } = tree.children![2];
  assert.ok(source.slice(offset).startsWith('"a'));
  assert.equal(root(" 42 ").text, "42");
});

test("say what is wrong and where", () => {
  const cases: [string, RegExp, number, number][] = [
    ["", /empty/, 1, 1],
    [" \n", /empty/, 2, 1],
    ['{\n  "a": 1,\n}', /Remove the comma/, 2, 9],
    ["[1, 2,]", /Remove the comma/, 1, 6],
    ['{"a" 1}', /Expected “:”/, 1, 6],
    ['{"a": 1 "b": 2}', /Expected “,” or “}”/, 1, 9],
    ["{a: 1}", /name in double quotes/, 1, 2],
    ["[1", /Expected “,” or “\]”/, 1, 3],
    ['{"a":', /missing/, 1, 6],
    ["[,]", /found “,”/, 1, 2],
    ["['a']", /double quotes/, 1, 2],
    ["[hello]", /“hello” is not a JSON value/, 1, 2],
    ["[toString]", /not a JSON value/, 1, 2],
    ["[01]", /not a valid JSON number/, 1, 2],
    ["[.5]", /not a valid JSON number/, 1, 2],
    ['["a\nb"]', /no closing quote/, 1, 2],
    ['["a\tb"]', /escapes/, 1, 4],
    [String.raw`["a\x"]`, /valid escape/, 1, 4],
    ["// note\n1", /comments/, 1, 1],
    ["[1, /* two */ 2]", /comments/, 1, 5],
    ["1 2", /after the end/, 1, 3],
  ];
  for (const [source, message, line, col] of cases) {
    const result = parseJson(source);
    assert.ok("error" in result, source);
    assert.match(result.error, message, source);
    assert.deepEqual([result.line, result.col], [line, col], source);
  }
});

test("accept exactly what JSON.parse accepts", () => {
  const samples = [
    "0",
    "-0.0",
    "1e5",
    "1E-5",
    "1.",
    "-",
    "+1",
    "00",
    "1e",
    '""',
    '"\\u12"',
    '"\\/"',
    "tru",
    "nul",
    "{}",
    "[ ]",
    "[[],{}]",
    '{"":""}',
    "[1 2]",
    "}",
    '{"a":}',
    "NaN",
    "Infinity",
    "\u00a01",
    '"\u2028"',
    '"\x7f"',
    "[1]]",
  ];
  for (const source of samples) {
    let valid = true;
    try {
      JSON.parse(source);
    } catch {
      valid = false;
    }
    assert.equal("root" in parseJson(source), valid, source);
  }
});

test("large files are read or refused, never crash", () => {
  const long = JSON.stringify("x\\".repeat(1_000_000));
  assert.equal(root(long).text, long);
  const nested = (depth: number) => "[".repeat(depth) + "]".repeat(depth);
  root(nested(maxDepth));
  for (const source of [nested(100_000), `[${"1,".repeat(maxValues)}1]`]) {
    const result = parseJson(source);
    assert.ok("tooLarge" in result);
  }
});

test("list the rows of open objects and arrays only", () => {
  const tree = root('{"a": [1, {"b": 2}], "a": {}, "c": 3}');
  const paths = (open: Iterable<string>) =>
    visibleRows(tree, new Set(open)).map((row) => row.path);
  assert.deepEqual(paths([]), [""]);
  assert.deepEqual(paths([""]), ["", "/0", "/1", "/2"]);
  // An open array inside a closed object stays hidden.
  assert.deepEqual(paths(["/0"]), [""]);
  assert.deepEqual([...openPaths(tree)], ["", "/0", "/0/1"]);
  assert.deepEqual(paths(openPaths(tree)), [
    "",
    "/0",
    "/0/0",
    "/0/1",
    "/0/1/0",
    "/1",
    "/2",
  ]);
});

test("open as many levels as fit, and always the root", () => {
  const tree = root("[[1, 2], [3, 4], [5, 6]]");
  assert.deepEqual([...openPaths(tree, 8)], ["", "/0", "/1"]);
  assert.deepEqual([...openPaths(tree, 2)], [""]);
});
