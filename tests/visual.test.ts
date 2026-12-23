import test from "node:test";
import assert from "node:assert/strict";
import { cell, newDoc } from "../src/model.ts";
import { docFromBytes, fileBytes } from "../src/contents.ts";
import { readProgram } from "../src/visual/read.ts";
import { emit, changedLines } from "../src/visual/emit.ts";
import {
  bodies,
  fields,
  groups,
  inputs,
  named,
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
  indexDraft,
  move,
  setInput,
  updateNode,
  type Draft,
} from "../src/visual/edit.ts";
import {
  createBlock,
  number,
  parameter,
  reference,
  text,
} from "../src/visual/palette.ts";
import { applyVisual, ensureStdio, problem } from "../src/visual/document.ts";

function draft(source: string, cell = false): Draft {
  const { program } = readProgram(source, cell);
  return { program, loose: [] };
}
const find = (d: Draft, kind: Kind, name?: string) =>
  [...indexDraft(d).nodes.values()].find(
    (n) => n.kind === kind && (!name || named(n) === name),
  )!;
const port = (node: Block, i = 0) => inputs(node)[i].value.id;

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
  d = ensureStdio(add(d, body.id, print, 1));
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
  assert.equal(emit(ensureStdio(d).program), emit(d.program));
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
  d = add(d, yes.id, createBlock("Break", indexDraft(d)));
  const extra = createBlock("Assign", indexDraft(d), "extra");
  d = add(d, bodies(fn)[0].id, extra);
  d = move(d, extra.id, bodies(fn)[0].id, 2);
  assert.match(emit(d.program), /sum\(int extra\)/);
  assert.match(emit(d.program), /xs\[\]=\{2, 4, 6\}/);
  assert.match(
    emit(d.program),
    /if\(xs\[0\]\) \{\n        break;\n    \} else \{\n        xs\[1\]\+\+;/,
  );
  assert.match(emit(d.program), /extra = 0;\n    return/);
  const original = emit(d.program);
  const again = duplicate(d, extra.id);
  assert.equal(emit(discard(again.draft, again.id).program), original);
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
