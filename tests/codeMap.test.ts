import assert from "node:assert/strict";
import test from "node:test";
import { cell, newDoc, type Doc } from "../src/model.ts";
import { analyze } from "../src/codeMap/analyze.ts";
import {
  arrange,
  bounds,
  diagram,
  entry,
  freePosition,
  maxCards,
  neighborhood,
  output,
  place,
  routes,
  withPins,
} from "../src/codeMap/layout.ts";
import { canMap, mapSources, type CodeGraph } from "../src/codeMap/model.ts";

function map(doc: Doc, others: Doc[] = [], project = false) {
  return analyze(mapSources(doc, [doc, ...others], project));
}

function links({ symbols, references }: CodeGraph) {
  return references.map((r) =>
    [symbols[r.from].name, r.kind, symbols[r.to].name].join(" "),
  );
}

test("the map distinguishes definitions, parameters and variables from calls and records the reason for each call", () => {
  const file = newDoc(
    "number.c",
    [
      "int total, limit = 3;",
      "int twice(int x);",
      "int twice(int n) { return n * 2; }",
      "int main(void) {",
      "  int value = twice(limit);",
      "  if (value) total += twice(value);",
      '  printf("%d", twice(value)); // twice(0)',
      '  puts("twice(limit)");',
      "  return twice(total);",
      "}",
    ].join("\n"),
  );
  const graph = map(file);
  assert.deepEqual(
    graph.symbols.map((s) => [s.name, s.kind]),
    [
      ["total", "Global"],
      ["limit", "Global"],
      ["twice", "Function"],
      ["n", "Parameter"],
      ["main", "Function"],
      ["value", "Local"],
      ["printf", "External"],
      ["puts", "External"],
    ],
  );
  assert.equal(graph.symbols[1].declaration, "int limit = 3");
  assert.equal(graph.symbols[3].owner, 2);
  assert.equal(graph.symbols[5].owner, 4);
  const calls = graph.references.filter((r) => r.to === 2);
  assert.deepEqual(
    calls.map((r) => r.context),
    [
      "Initializes value",
      "Assignment to total · if (value)",
      "Argument to printf",
      "Return value",
    ],
  );
  assert.deepEqual(calls[0].site, {
    file: file.id,
    cell: undefined,
    line: 5,
    col: 15,
    len: 5,
    text: "int value = twice(limit);",
  });
  assert.ok(links(graph).includes("main Update total"));
  assert.deepEqual(graph.warnings, []);
});

test("the inspector quotes nearby documentation and ignores unrelated or ordinary comments", () => {
  const graph = map(
    newDoc(
      "notes.c",
      [
        "/// Counts matching items.",
        "/// Starts at zero.",
        "int count;",
        "/**",
        " * Produces a <label>.",
        " */",
        "void label(void){}",
        "/// A separate note.",
        "",
        "int more;",
        "// Not documentation",
        "int last;",
      ].join("\n"),
    ),
  );
  assert.deepEqual(
    graph.symbols.map((s) => s.documentation),
    [
      "Counts matching items.\nStarts at zero.",
      "Produces a <label>.",
      undefined,
      undefined,
    ],
  );
});

test("argument expressions keep nested commas and match named parameters by position", () => {
  const graph = map(
    newDoc(
      "arguments.c",
      [
        "int compute(int, int n, const char* text, int (*transform)(int)) { return transform(n); }",
        'int main(){ return compute(12, /* note */ max(2, 4), "x,y", &inc); }',
      ].join("\n"),
    ),
  );
  const inputNames = graph.references
    .find((r) => graph.symbols[r.to].name === "compute")!
    .inputs?.map((input) => [
      graph.symbols[input.parameter].name,
      input.expression,
    ]);
  assert.deepEqual(inputNames, [
    ["n", "max(2, 4)"],
    ["text", '"x,y"'],
    ["transform", "&inc"],
  ]);
  assert.equal(
    graph.references.find((r) => r.kind === "Indirect call")!.inputs,
    undefined,
  );
  assert.equal(
    graph.references.find((r) => graph.symbols[r.to].name === "max")!.inputs,
    undefined,
  );
});

test("separate shadows, array bounds, function pointers and recursion keep their targets", () => {
  const doc = newDoc(
    "recursive.c",
    [
      "int rec(int n) { return n ? rec(n-1) : 1; }",
      "void run(int n, int (*apply)(int)) {",
      "  { int n[n]; n[0] = apply(2); }",
      "  for (int n=0; n<2; n++) (*apply)(n);",
      "  int value = rec(n);",
      "  value = sizeof(value);",
      "  int (*ptr)(int) = &rec;",
      "  ptr(value);",
      "}",
    ].join("\n"),
  );
  const graph = map(doc);
  const refs = (name: string) =>
    graph.symbols
      .filter((s) => s.name === name)
      .map((s) =>
        graph.references.filter((r) => r.to === s.id).map((r) => r.site.line),
      );
  assert.deepEqual(refs("n"), [[1, 1], [3, 5], [3], [4, 4, 4]]);
  assert.ok(links(graph).includes("rec Call rec"));
  assert.equal(
    links(graph).filter((s) => s === "run Indirect call apply").length,
    2,
  );
  assert.ok(links(graph).includes("run Indirect call ptr"));
  assert.ok(links(graph).includes("run Address rec"));
  assert.ok(links(graph).includes("run Write value"));
  assert.deepEqual(refs("value"), [[6, 6, 8]]);
});

test("nested workspace headers, header cycles, private names and project definitions", () => {
  const doc = newDoc(
    "src/app.c",
    '#include "../inc/a.h"\nint main(){ return helper(n) + calc(1) + hidden(); }',
  );
  const a = newDoc("inc/a.h", '#include "b.h"\nint calc(int);');
  const b = newDoc(
    "inc/b.h",
    '#include "a.h"\nextern int n;\nstatic inline int helper(int n){return n;}',
  );
  const other = newDoc(
    "src/more.c",
    "int n=1; int calc(int i){return i;} static int hidden(void){return 5;}",
  );
  const unrelated = newDoc("b.h", "int wrong(void);");
  const files = [a, b, other, unrelated];
  const single = map(doc, files);
  assert.equal(
    single.symbols.find((s) => s.name === "calc")?.kind,
    "Prototype",
  );
  assert.ok(!single.symbols.some((s) => s.name === "wrong"));
  const graph = map(doc, files, true);
  assert.deepEqual(
    graph.references
      .filter((r) => graph.symbols[r.from].name === "main")
      .map((r) => [graph.symbols[r.to].name, graph.symbols[r.to].site?.file]),
    [
      ["helper", b.id],
      ["n", other.id],
      ["calc", other.id],
      ["hidden", undefined],
    ],
  );
  assert.equal(graph.symbols.filter((s) => s.name === "calc").length, 1);
  const ambiguous = map(
    doc,
    [...files, newDoc("other.c", "int calc(int i){return 0;}")],
    true,
  );
  assert.ok(
    ambiguous.symbols.some(
      (s) => s.name === "calc" && s.declaration.includes("Multiple"),
    ),
  );
});

test("a private declaration cannot bind another file's public function", () => {
  const doc = newDoc(
    "a.c",
    "static int hidden(void); int run(){return hidden();}",
  );
  const other = newDoc("b.c", "int hidden(void){return 9;}");
  const graph = map(doc, [other], true);
  const target = graph.symbols[graph.references[0].to];
  assert.equal(target.kind, "Prototype");
  assert.equal(target.site?.file, doc.id);
});

test("cell IDs, lexical visibility and declarations survive intervening Markdown and outputs", () => {
  const doc = newDoc("map.ccnb");
  doc.cells = [
    cell("code", "int sum=add(2, 4);"),
    cell("markdown", "int fake;"),
    cell("code", "sum++;"),
    cell("declarations", "int add(int a, int b) { return a+b; }"),
    cell("code", "int sum=0; sum += 1;"),
  ];
  doc.cells[0].output = { text: "int fake;", series: [] };
  const copy = structuredClone(doc);
  const data = mapSources(doc, [doc, newDoc("app.c")], true);
  assert.equal(data.length, 1);
  assert.ok(!JSON.stringify(data).includes("fake"));
  const graph = analyze(data);
  assert.deepEqual(links(graph), [
    "add Use a",
    "add Use b",
    "Cell 1 Call add",
    "Cell 3 Update sum",
    "Cell 5 Update sum",
  ]);
  assert.deepEqual(
    graph.references.slice(-2).map((r) => graph.symbols[r.to].site?.cell),
    [doc.cells[0].id, doc.cells[4].id],
  );
  assert.deepEqual(doc, copy);
});

test("C++ text can be mapped without compiling it, including qualified names, methods and range loops", () => {
  const doc = newDoc(
    "types.txt",
    [
      "namespace ns { struct S { int get(int n){return n;} };",
      "template<class T> T twice(const T& value){ return value+value; } }",
      "int main(){ ns::S s; std::vector<int> xs={1,2};",
      '  for (auto x : xs) std::printf("%d", ns::twice<int>(s.get(x))); }',
    ].join("\n"),
  );
  assert.ok(canMap(doc));
  assert.ok(!canMap(newDoc("notes.md")));
  const graph = map(doc);
  assert.ok(links(graph).includes("main Call ns::twice"));
  assert.ok(links(graph).includes("main Call ns::S::get"));
  assert.ok(links(graph).includes("main Use x"));
  assert.ok(links(graph).includes("main Use xs"));
  assert.equal(
    graph.symbols.find((s) => s.name === "std::printf")?.kind,
    "External",
  );
});

test("member uses and range bindings stay distinct from same-named outer variables", () => {
  const graph = map(
    newDoc(
      "records.txt",
      [
        "int id; struct Counter { int id; int bump(){this->id++; return ++id;} };",
        "int demo(){ Counter c; auto [points,scale] = values();",
        "  for (const auto& [points,y] : points) plot(points,y);",
        "  return scale*c.bump()+c.id; }",
      ].join("\n"),
    ),
  );
  assert.equal(
    graph.symbols.find((s) => s.name === "Counter::id")?.kind,
    "Field",
  );
  assert.ok(!graph.references.some((r) => r.to === 0));
  assert.ok(links(graph).includes("demo Call Counter::bump"));
  assert.ok(links(graph).includes("demo Use Counter::id"));
  assert.equal(
    links(graph).filter((link) => link === "Counter::bump Update Counter::id")
      .length,
    2,
  );
  const points = graph.symbols.filter((s) => s.name === "points");
  assert.equal(points.length, 2);
  assert.deepEqual(
    graph.references
      .filter((r) => graph.symbols[r.to].name === "points")
      .map((r) => r.to),
    points.map((s) => s.id),
  );
});

test("lambda bodies, captures and input names have a separate scope, including immediate calls", () => {
  const graph = map(
    newDoc(
      "lambda.txt",
      [
        "int run(int x){",
        "  int sum=0;",
        "  auto add=[&sum](int x){sum+=x;return transform(x);};",
        "  return add(x) + [](int n){return n*2;}(5);",
        "}",
      ].join("\n"),
    ),
  );
  const refs = links(graph);
  assert.ok(refs.includes("add Call transform"));
  assert.ok(!refs.includes("run Call transform"));
  assert.ok(refs.includes("run Capture sum"));
  assert.ok(refs.includes("add Update sum"));
  const calls = graph.references.filter(
    (r) => r.kind === "Call" && graph.symbols[r.to].kind === "Lambda",
  );
  assert.deepEqual(
    calls.map((c) => c.inputs?.[0].expression),
    ["x", "5"],
  );
  const param = graph.symbols[calls[0].inputs![0].parameter];
  assert.equal(param.owner, calls[0].to);
});

test("global receivers, element writes and overloads link only when a target is known", () => {
  const graph = map(
    newDoc(
      "unresolved.txt",
      [
        "namespace values { struct Record {int data; int read(){return data;} }; }",
        "values::Record record;",
        "int parse(int n){return n;} int parse(double n){return n;}",
        "int main(){ int arr[1]; record.data=1; arr[0]=record.read(); return parse(arr[0]); }",
      ].join("\n"),
    ),
  );
  const refs = links(graph);
  assert.ok(refs.includes("main Write values::Record::data"));
  assert.ok(refs.includes("main Write element arr"));
  assert.ok(refs.includes("main Call values::Record::read"));
  const parse = graph.references.find(
    (r) => graph.symbols[r.to].name === "parse",
  )!;
  assert.equal(graph.symbols[parse.to].kind, "Ambiguous");
  assert.equal(parse.inputs, undefined);
});

test("directives, broken code and empty documents do not invent calls", () => {
  const doc = newDoc(
    "macro.c",
    [
      "#define RUN(x) fake(x)",
      "int f(void){ return RUN(2); }",
      "int missing(",
    ].join("\n"),
  );
  const graph = map(doc);
  assert.ok(links(graph).includes("f Use RUN"));
  assert.ok(!graph.symbols.some((s) => s.name === "fake"));
  assert.ok(graph.warnings.length);
  assert.equal(map(newDoc("blank.c", "/* int main(); */")).symbols.length, 0);
  assert.throws(
    () => map(newDoc("large.c", " ".repeat(2 * 1024 * 1024 + 1))),
    /2 MiB/,
  );
});

test("statement steps preserve conditions, for headers, else arms and returns in source order", () => {
  const graph = map(
    newDoc(
      "step.c",
      [
        "int sum(int n) {",
        "  int total = 0;",
        "  for (int i = 0; i < n; ++i) {",
        "    if (i % 2) continue;",
        "    else total += i;",
        "  }",
        "  return total;",
        "}",
      ].join("\n"),
    ),
  );
  const fn = graph.symbols[0];
  assert.deepEqual(
    fn.steps?.map((s) => [s.site.text, s.depth, s.site.line]),
    [
      ["int total = 0;", 0, 2],
      ["for (int i = 0; i < n; ++i)", 0, 3],
      ["if (i % 2)", 1, 4],
      ["continue;", 2, 4],
      ["else", 1, 5],
      ["total += i;", 2, 5],
      ["return total;", 0, 7],
    ],
  );
  assert.equal(output(fn), "total");
});

test("recursive, repeated and disconnected calls lay out without overlaps or synthetic local self-loops", () => {
  const graph = map(
    newDoc(
      "graph.c",
      [
        "int a(int n);",
        "int b(int n){return n ? a(n-1) : 1;}",
        "int a(int n){ return b(n); }",
        "int rec(int n){return n ? rec(n-1) : 1;}",
        "int other(void){int x=4;return x;}",
        "int main(void){return a(1)+a(2)+b(4)+rec(3);}",
      ].join("\n"),
    ),
  );
  const all = diagram(graph);
  const start = entry(graph).id;
  assert.equal(graph.symbols[start].name, "main");
  assert.equal(all.cards.size, 5);
  assert.equal(all.edges.filter((e) => e.from === e.to).length, 1);
  assert.ok(all.edges.some((e) => e.from === start && e.count === 2));
  assert.equal(neighborhood(all, start).cards.size, 4);
  const layout = arrange(all, start, true);
  assert.deepEqual(layout, arrange(all, start, true));
  const frame = bounds(layout.cards);
  const compact = arrange(all, start, false);
  for (const [id, card] of layout.cards) {
    assert.ok(card.x >= frame.x && card.y >= frame.y);
    assert.ok(card.x + card.width <= frame.x + frame.width);
    assert.ok(card.y + card.height <= frame.y + frame.height);
    assert.ok(compact.cards.get(id)!.height < card.height);
    for (const other of layout.cards.values()) {
      if (card === other) continue;
      assert.ok(
        card.x + card.width <= other.x ||
          other.x + other.width <= card.x ||
          card.y + card.height <= other.y ||
          other.y + other.height <= card.y,
      );
    }
  }
  const paths = routes(layout);
  assert.equal(paths.length, all.edges.length);
  assert.ok(paths.every((r) => !/(NaN|undefined|Infinity)/.test(r.path)));
});

test("pinning a variable reroutes its uses and preserves focus and automatic positions", () => {
  const graph = map(
    newDoc(
      "pins.c",
      [
        "int base(void){return 1;}",
        "int other(void){return base();}",
        "int main(){ int x = other(); return x + base(); }",
      ].join("\n"),
    ),
  );
  const all = diagram(graph);
  const start = entry(graph).id;
  const id = graph.symbols.find((s) => s.name === "x")!.id;
  const layout = arrange(neighborhood(all, start), start, true);
  const original = structuredClone(layout);
  const pinned = withPins(graph, layout, new Set([id]), start);
  const point = freePosition(layout, start);
  const moved = place(pinned, new Map([[id, point]]));
  assert.equal(moved.edges.length, 3);
  assert.ok(moved.edges.every((e) => e.from === start));
  assert.ok(moved.edges.some((e) => !e.call && e.to === id));
  assert.equal(moved.cards.get(id)!.x, point.x);
  assert.deepEqual(layout, original);
  assert.equal(withPins(graph, layout, new Set()), layout);
});

test("large neighborhoods bound the drawing while keeping all symbols and references searchable", () => {
  const count = maxCards + 50;
  const calls = Array.from({ length: count }, (_, i) => "f" + i + "();").join(
    "\n",
  );
  const graph = map(newDoc("large.c", "int main(){" + calls + "}"));
  const all = diagram(graph);
  const focus = neighborhood(all, entry(graph).id);
  assert.equal(focus.cards.size, maxCards);
  assert.equal(focus.edges.length, maxCards - 1);
  assert.equal(all.cards.size, count + 1);
  assert.equal(all.edges.length, count);
  assert.equal(neighborhood(all, graph.symbols.at(-1)!.id).cards.size, 2);
});
