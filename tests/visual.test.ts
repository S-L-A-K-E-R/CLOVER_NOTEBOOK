import test from "node:test";
import assert from "node:assert/strict";
import {
  start,
  placeBlock,
  wire,
  removeBlock,
  type Frame,
} from "../src/visual/actions.ts";
import {
  arrangeBoard,
  wirePath,
  pageSize,
  portKey,
} from "../src/visual/board.ts";
import { cell, MAX_FILE, newDoc } from "../src/model.ts";
import { docFromBytes, fileBytes } from "../src/contents.ts";
import { readProgram } from "../src/visual/read.ts";
import { emit, changedLines } from "../src/visual/emit.ts";
import {
  bodies,
  fields,
  groups,
  inputs,
  named,
  validNumber,
  type Block,
  type Kind,
} from "../src/visual/model.ts";
import {
  add,
  addElse,
  addValue,
  changeField,
  connect,
  detach,
  discard,
  duplicate,
  functionFor,
  indexDraft,
  move,
  removeValue,
  setInput,
  updateNode,
  type Draft,
} from "../src/visual/edit.ts";
import {
  createBlock,
  type Tool,
  number,
  parameter,
  reference,
  text,
} from "../src/visual/palette.ts";
import {
  applyVisual,
  ensureIOHeader,
  problem,
  sourceDownload,
} from "../src/visual/document.ts";

function draft(source: string, cell = false): Draft {
  const { program } = readProgram(source, cell);
  return { program, loose: [] };
}
const find = (d: Draft, kind: Kind, name?: string) =>
  [...indexDraft(d).nodes.values()].find(
    (n) => n.kind === kind && (!name || named(n) === name),
  )!;
const port = (node: Block, i = 0) => inputs(node)[i].value.id;

test("review exports the exact file encoding or a single C cell, and checks the encoded file size on Apply", () => {
  const file = docFromBytes(
    "lib/meter.cpp",
    new TextEncoder().encode("\ufeffint n;\r\n"),
  );
  const copy = sourceDownload(file, file.id, "int n = 7;\n");
  assert.equal(copy.name, "meter.cpp");
  assert.deepEqual(
    copy.bytes,
    new TextEncoder().encode("\ufeffint n = 7;\r\n"),
  );
  assert.equal(file.source, "int n;\n");
  const notebook = newDoc("lib/run.ccnb");
  const code = cell("code", "a++;");
  notebook.cells = [cell("markdown", "# Results"), code];
  assert.deepEqual(sourceDownload(notebook, code.id, "a--;"), {
    name: "run.cell-2.c",
    bytes: new TextEncoder().encode("a--;"),
  });
  const wide = "界".repeat(Math.ceil(MAX_FILE / 3));
  assert.throws(() => applyVisual(file, file, file.id, wide), /limit/);
  assert.throws(() => applyVisual(notebook, notebook, code.id, wide), /limit/);
  assert.deepEqual(changedLines("a\nb", "a\nb"), {
    start: 0,
    oldEnd: 0,
    newEnd: 0,
  });
});

test("source survives a visual round trip byte for byte, including C++ and unrecognized syntax", () => {
  for (const source of [
    "",
    " \n\n\t",
    "#define BOTH(x, y) ((x) + (y))\n#if ON\nint unused;\n#endif\n",
    "// Header\nint  * f( const int *x, int n ) { /* kept */ return 0; }\n",
    'int a[3] = { 1,2, 3, }; int main(void) { int x,y; scanf("%d", &x); if(x) y=3; else y=4;return y; }',
    'int run(){for(int i=0; i<10; i++) puts("hi");do{work();}while(!ready);}',
    "namespace util { int scale(const int &x) {return (x*2);}} int main(){auto x=util::scale(7);return x;}",
    "template <class T> T add(T a,T b){return a+b;}\nstruct A { int f(){return 2;} };",
    "auto f=[n](int arg){return arg+n;};",
    'int f(){return do_work(/* first */ a, nested(1,2), "look, a comma");}\n',
    "void f( // still writing",
    '\nint main() { char *sample = "\\x31"; return 0; }\n',
  ]) {
    const first = draft(source);
    assert.equal(emit(first.program), source);
    assert.equal(emit(draft(emit(first.program)).program, 2), source);
  }
  const bytes = new TextEncoder().encode(
    "\uFEFF// café\r\nint main(void) { return 0; }\r\n",
  );
  const file = docFromBytes("keep.c", bytes);
  const same = applyVisual(
    file,
    file,
    file.id,
    emit(draft(file.source).program),
  );
  assert.equal(same, file);
  assert.deepEqual(fileBytes(same), bytes);
  const next = applyVisual(file, file, file.id, file.source.replace("0", "7"));
  assert.deepEqual(
    fileBytes(next),
    new TextEncoder().encode(
      "\uFEFF// café\r\nint main(void) { return 7; }\r\n",
    ),
  );
});

test("create a working main, variable, math, output and return using only palette blocks and connections", () => {
  let d = draft("");
  const root = bodies(d.program)[0];
  const main = createBlock("Main", indexDraft(d));
  d = add(d, root.id, main);
  const body = bodies(main)[0];
  const value = createBlock("Variable", indexDraft(d));
  d = add(d, body.id, value, 0);
  d = changeField(d, value.id, "Name", "answer");
  const math = createBlock("Operation", indexDraft(d));
  d = { ...d, loose: [{ node: math, scope: body.id }] };
  assert.match(problem(d)!.message, /Connect/);
  d = changeField(d, math.id, "Operator", "*");
  d = changeField(d, port(math), "Value", "6");
  d = changeField(d, port(math, 1), "Value", "7");
  d = connect(d, math.id, port(value));
  const print = createBlock("Print number", indexDraft(d), "0");
  d = ensureIOHeader(add(d, body.id, print, 1));
  d = connect(d, value.id, port(print, 1));
  assert.equal(problem(d), undefined);
  assert.equal(
    emit(d.program),
    '#include <stdio.h>\nint main(void) {\n    int answer = (6 * 7);\n    printf("%d\\n", answer);\n    return 0;\n}\n',
  );
  const reopened = draft(emit(d.program));
  assert.equal(named(find(reopened, "Operation"), "Operator"), "*");
  assert.equal(find(reopened, "Variable").id !== value.id, true);
  assert.equal(inputs(find(reopened, "Print")).length, 2);
  assert.equal(emit(ensureIOHeader(d).program), emit(d.program));
});

test("changing a single socket preserves unrelated comments, indentation and declarations", () => {
  const source =
    "#include <stdio.h>\n\n// Convert a reading.\nint scale (int n) {\n\treturn  n * 5; // factor\n}\n";
  const d = draft(source);
  const next = setInput(d, port(find(d, "Operation"), 1), number("7"));
  assert.equal(emit(next.program), source.replace("5", "7"));
  assert.equal(emit(d.program), source);
  assert.deepEqual(changedLines(source, emit(next.program)), {
    start: 4,
    oldEnd: 5,
    newEnd: 5,
  });
  const plus = changeField(next, find(next, "Operation").id, "Operator", "+");
  assert.match(emit(plus.program), /\(n \+ 7\)/);
});

test("direct links respect shadowing and cannot connect to themselves or to later names", () => {
  let d = draft(
    "int f(int value) { int total=value; if(total) { int value=2; total+=value; } return value; }",
  );
  const outer = find(d, "Parameter"),
    inner = find(d, "Variable", "value"),
    total = find(d, "Variable", "total");
  assert.throws(() => connect(d, total.id, port(total)), /itself/);
  assert.throws(() => connect(d, inner.id, port(total)), /scope/);
  d = changeField(d, outer.id, "Name", "n");
  assert.equal(
    emit(d.program),
    "int f(int n) { int total=n; if(total) { int value=2; total+=value; } return n; }",
  );
  assert.throws(
    () => move(d, find(d, "If").id, bodies(find(d, "If"))[0].id, 0),
    /itself/,
  );
});

test("execution order, branch ownership, list items and parameters can be changed independently", () => {
  let d = draft(
    "int sum(void) {\n    int xs[]={2, 4};\n    if(xs[0]) xs[1]++;\n    return xs[1];\n}\n",
  );
  const fn = find(d, "Function"),
    branch = find(d, "If");
  d = add(d, groups(fn)[0].id, parameter("extra"));
  d = add(d, groups(find(d, "List"))[0].id, number("6"));
  d = updateNode(d, branch.id, addElse);
  const [yes, no] = bodies(find(d, "If"));
  d = move(d, yes.items[0].id, no.id, 0);
  d = add(d, yes.id, createBlock("Change", indexDraft(d), "extra"));
  const extra = createBlock("Assign", indexDraft(d), "extra");
  d = add(d, bodies(fn)[0].id, extra);
  d = move(d, extra.id, bodies(fn)[0].id, 2);
  assert.match(emit(d.program), /sum\(int extra\)/);
  assert.match(emit(d.program), /xs\[\]=\{2, 4, 6\}/);
  assert.match(
    emit(d.program),
    /if\(xs\[0\]\) \{\n        extra\+\+;\n    \} else \{\n        xs\[1\]\+\+;/,
  );
  assert.match(emit(d.program), /extra = 0;\n    return/);
  const original = emit(d.program);
  const again = duplicate(d, extra.id);
  assert.equal(emit(discard(again.draft, again.id).program), original);
});

test("detached expressions keep references and cannot wire them into earlier declarations or a different scope", () => {
  let d = draft(
    "int f(){int x=1; int y=2; if(x) {int y=3; return 0;} return y+1;}",
  );
  const fn = find(d, "Function");
  const x = find(d, "Variable", "x");
  const y = find(d, "Variable", "y");
  const sum = find(d, "Operation");
  const innerReturn = find(d, "Return");
  assert.throws(() => connect(d, sum.id, port(innerReturn)), /out of scope/);
  d = detach(d, sum.id, bodies(fn)[0].id);
  assert.throws(() => connect(d, sum.id, port(x)), /out of scope/);
  assert.throws(() => connect(d, sum.id, port(y)), /out of scope/);
  d = changeField(d, y.id, "Name", "offset");
  assert.equal(emit(d.loose[0].node), "offset+1");
  const last = bodies(find(d, "Function"))[0].items.at(-1)!;
  assert.match(
    emit(connect(d, sum.id, port(last)).program),
    /return \(offset\+1\);/,
  );
});

test("a call points to a single definition and never guesses between C++ overloads", () => {
  const d = draft("int twice(int x){return 2*x;} int main(){return twice(4);}");
  const call = find(d, "Result");
  const definition = find(d, "Function", "twice");
  assert.equal(functionFor(indexDraft(d), call), definition);
  assert.match(
    emit(changeField(d, definition.id, "Name", "scale").program),
    /return scale\(4\);/,
  );
  const overloaded = draft(
    "int f(int x){return x;} double f(double x){return x;} int main(){return f(4);}",
  );
  assert.equal(
    functionFor(indexDraft(overloaded), find(overloaded, "Result")),
    undefined,
  );
  const next = changeField(
    overloaded,
    find(overloaded, "Function").id,
    "Name",
    "one",
  );
  assert.match(emit(next.program), /int one\(int x\).*return f\(4\);/);
});

test("number fields allow C and C++ literals without becoming operators or arbitrary source", () => {
  for (const literal of [
    "true",
    "-12",
    "+7",
    "0755",
    "0xffUL",
    "0b11",
    "1'000",
    "2e-6",
    ".5f",
    "0x1.fp4",
  ])
    assert.ok(validNumber(literal), literal);
  for (const bad of [
    "",
    "08",
    "0b012",
    "0xff+",
    "1-2",
    "7no",
    "1''2",
    "3e+",
    "1.2.3",
    "2;",
  ])
    assert.ok(!validNumber(bad), bad);
  const d = draft("int f(int x){return x-1;}");
  const id = find(d, "Number").id;
  const result = changeField(d, id, "Value", "-2");
  assert.equal(emit(result.program), "int f(int x){return x-(-2);}");
  assert.match(problem(changeField(d, id, "Value", "1xx"))!.message, /number/);
});

test("direct initialization and pointer declarations retain token boundaries", () => {
  let d = draft("int&f(int*p){int n(5); int a{6}; char *x;return *p;}");
  for (const [kind, name, key] of [
    ["Function", "f", "Return type"],
    ["Parameter", "p", "Type"],
    ["Variable", "x", "Type"],
  ] as const)
    d = changeField(d, find(d, kind, name).id, key, "int");
  d = setInput(d, port(find(d, "Variable", "a")), number("8"));
  d = setInput(d, port(find(d, "Variable", "n")), number("7"));
  assert.equal(
    emit(d.program),
    "int f(int p){int n(7); int a{8}; int x;return *p;}",
  );
});

test("remove and restore a value without removing surrounding comments or array bounds", () => {
  let d = draft(
    "void f(){int x /* x == 0 */ = 3; int a[]={2,3}; return /* note */ x;}",
  );
  for (const kind of ["Variable", "Array", "Return"] as const)
    d = updateNode(d, find(d, kind).id, removeValue);
  assert.equal(
    emit(d.program),
    "void f(){int x /* x == 0 */; int a[2]; return /* note */;}",
  );
  d = updateNode(d, find(d, "Array").id, addValue);
  assert.match(emit(d.program), /int a\[2\] = \{0\};/);
});

test("moving line comments and directives cannot hide the next statement or brace", () => {
  const d = draft("int main(){ int a;int b;// note\n return 0; }");
  const comment = find(d, "Comment");
  const body = bodies(find(d, "Function"))[0];
  for (const at of [0, 1, 3]) {
    const next = draft(emit(move(d, comment.id, body.id, at).program));
    assert.equal(bodies(find(next, "Function"))[0].items.length, 4);
    assert.equal(emit(find(next, "Comment")), "// note");
  }
  const file = draft("int x;\n#define LIMIT 3\nint y; int z;");
  const moved = move(
    file,
    find(file, "Define").id,
    bodies(file.program)[0].id,
    2,
  );
  assert.match(emit(moved.program), /\n#define LIMIT 3\n\s*int z;/);
});

test("disconnecting an input keeps the expression available for rewiring", () => {
  let d = draft("int f(){ int x; return work(7); }");
  d = updateNode(d, find(d, "Variable").id, addValue);
  const call = find(d, "Result");
  d = detach(d, call.id, bodies(find(d, "Function"))[0].id);
  assert.match(emit(d.program), /return 0;/);
  d = connect(d, d.loose[0].node.id, port(find(d, "Variable")));
  d = setInput(d, port(find(d, "Return")), reference("x"));
  assert.equal(emit(d.program), "int f(){ int x = work(7); return x; }");
  assert.equal(d.loose.length, 0);
});

test("explicit apply uses the current notebook, never stale copies, binary data or Markdown", () => {
  const original = newDoc("work.ccnb");
  original.cells = [cell("markdown", "Title"), cell("code", 'puts("Hello");')];
  const id = original.cells[1].id;
  const live = structuredClone(original);
  live.cells![1].output = { text: "old", series: [] };
  const d = draft(original.cells[1].source, true);
  const next = setInput(d, port(find(d, "Print")), text('Hello\n"there"'));
  const doc = applyVisual(original, live, id, emit(next.program));
  assert.equal(doc.cells![1].source, 'puts("Hello\\n\\"there\\"");');
  assert.equal(doc.cells![1].output?.text, "old");
  assert.equal(doc.cells![0], live.cells![0]);
  assert.throws(() => applyVisual(original, doc, id, "x"), /changed/);
  assert.throws(
    () => applyVisual(original, live, original.cells![0].id, "x"),
    /code or declarations/,
  );
  const binary = docFromBytes("image.c", new Uint8Array([0, 8, 2]));
  assert.throws(() => applyVisual(binary, binary, binary.id, "x"), /changed/);
  const literal = fields(find(d, "Text"))[0];
  assert.equal(literal.text, "Hello");
});

function insert(frame: Frame, tool: Tool, cpp = false, socket?: string) {
  return placeBlock(frame, indexDraft(frame.draft), { tool }, cpp, socket);
}

test("C++ streams, template functions, methods and range loops keep their surrounding syntax", () => {
  const source = [
    "#include <iostream>",
    "namespace demo {",
    "  template <class T> T add(T n) { return n + 1; }",
    "  struct Scale { int k = 2; int calc(int n) const { return n*k; } };",
    "}",
    "int main() {",
    "  int data[] = { 2, 4 };",
    '  for (const auto& x : data) std::cout << "x = " << demo::add(x) << std::endl;',
    "}",
  ].join("\n");
  let d = draft(source);
  const fn = find(d, "Function", "calc");
  assert.equal(emit(fn), "int calc(int n) const { return n*k; }");
  assert.equal(emit(find(d, "Record", "Scale")).slice(-2), "};");
  assert.equal(emit(find(d, "Function", "add")).startsWith("template"), true);
  assert.equal(inputs(find(d, "Stream")).length, 3);
  assert.equal(named(find(d, "Range")), "x");
  d = changeField(d, find(d, "Range").id, "Name", "item");
  d = setInput(d, port(find(d, "Variable", "k")), number("4"));
  assert.equal(
    emit(d.program),
    source
      .replace("k = 2", "k = 4")
      .replace("& x", "& item")
      .replace("add(x)", "add(item)"),
  );
  const stream = groups(find(d, "Stream"))[0];
  d = add(d, stream.id, text("done"));
  assert.match(emit(d.program), /std::endl << "done";/);
  d = discard(d, stream.items[0].id);
  assert.match(emit(d.program), /std::cout << demo::add\(item\)/);
});

test("create both loop styles from blank, with scoped counters and language-specific output", () => {
  for (const cpp of [false, true]) {
    let frame = insert(start(draft("").program), "Main", cpp);
    frame = insert(frame, cpp ? "For each" : "Repeat", cpp);
    const loop = indexDraft(frame.draft).nodes.get(frame.selected)!;
    frame = insert(
      { ...frame, scope: bodies(loop)[0].id },
      "Print number",
      cpp,
    );
    const next = changeField(frame.draft, loop.id, "Name", "counter");
    const result = emit(next.program, 2);
    assert.equal(
      result,
      cpp
        ? '#include <iostream>\nint main() {\n  int items[] = {1, 2, 3};\n  for (const auto& counter : items) {\n    std::cout << counter << "\\n";\n  }\n  return 0;\n}\n'
        : '#include <stdio.h>\nint main(void) {\n  for (int counter = 0; (counter < 3); ++counter) {\n    printf("%d\\n", counter);\n  }\n  return 0;\n}\n',
    );
    const back = draft(result);
    assert.equal(problem(back), undefined);
    assert.equal(named(find(back, cpp ? "Range" : "For")), "counter");
    assert.equal(emit(back.program), result);
    const index = indexDraft(back);
    const body = bodies(find(back, cpp ? "Range" : "For"))[0];
    const board = arrangeBoard(back, index, body);
    assert.ok(
      board.wires.some(
        (w) => !w.flow && w.from.card === index.owner.get(body.id)!.id,
      ),
    );
  }
});

test("execution ports reorder one group, value ports reject loops and a deleted board leaves no orphan values", () => {
  const f = start(
    draft("int main(){ int x=2; int y=3; if(x) y++; return y; }").program,
  );
  const index = indexDraft(f.draft);
  const [x, y, branch] = index.lists.get(f.scope)!.items;
  const changed = wire(
    f,
    index,
    portKey("before", y.id),
    portKey("next", f.selected),
  );
  assert.equal(
    emit(changed.draft.program),
    "int main(){ int y=3; int x=2; if(x) y++; return y; }",
  );
  assert.throws(
    () => wire(f, index, portKey("value", x.id), portKey("input", port(x))),
    /itself/,
  );
  assert.throws(
    () => wire(f, index, portKey("value", x.id), portKey("before", y.id)),
    /same kind/,
  );
  const inside = insert(
    { ...f, scope: bodies(branch)[0].id, selected: branch.id },
    "Operation",
  );
  assert.equal(inside.draft.loose.length, 1);
  const next = removeBlock(
    { ...f, draft: inside.draft },
    indexDraft(inside.draft),
    branch.id,
  );
  assert.equal(next.draft.loose.length, 0);
  assert.equal(inside.draft.loose.length, 1);
  assert.throws(
    () => placeBlock(f, index, { tool: "unknown" as Tool }, false),
    /palette/,
  );
  assert.throws(
    () =>
      placeBlock(f, index, { tool: "Reference", binding: "external" }, false),
    /board/,
  );
});

test("board layout pages long functions and routes references between non-overlapping expression trees", () => {
  const f = start(
    draft(
      "int main(int n, int m) {\nint value=n*m;\n" +
        Array.from(
          { length: pageSize + 2 },
          (_, i) => 'printf("%d", value + ' + i + ");",
        ).join("\n") +
        "\nreturn 0;\n}",
    ).program,
  );
  const index = indexDraft(f.draft),
    scope = index.lists.get(f.scope)!;
  const board = arrangeBoard(f.draft, index, scope);
  assert.equal(board.total, pageSize + 4);
  const cards = [...board.cards.values()];
  assert.equal(cards.filter((n) => n.role === "step").length, pageSize);
  assert.ok(board.wires.some((w) => w.via?.length === 4));
  for (const [i, a] of cards.entries()) {
    for (const b of cards.slice(i + 1))
      assert.ok(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
      );
  }
  for (const w of board.wires)
    assert.doesNotMatch(
      wirePath(board, new Map(), w),
      /NaN|Infinity|undefined/,
    );
  const next = arrangeBoard(f.draft, index, scope, 1);
  assert.equal(next.first, pageSize);
  assert.equal(
    [...next.cards.values()].filter((n) => n.role === "step").length,
    4,
  );
  assert.ok(next.cards.has(scope.items.at(-1)!.id));
});

test("recovery fragments and original semicolons survive edits to neighboring declarations", () => {
  for (const source of [
    "struct Data { mu_stack(mu_Container*, SIZE) entries; };\nint x=1;",
    "struct Data { int n; };\nint x=1;",
    "#define EMPTY /* label */\nint x=1;",
    "void print(double complex value); \nint x=1;",
  ]) {
    const d = draft(source);
    assert.equal(emit(d.program), source);
    const changed = setInput(d, port(find(d, "Variable", "x")), number("9"));
    assert.equal(problem(changed), undefined);
    assert.equal(emit(changed.program), source.replace("x=1", "x=9"));
    assert.ok(
      emit(discard(d, find(d, "Variable", "x").id).program).includes(
        source.split("\n")[0].trim(),
      ),
    );
  }
});
