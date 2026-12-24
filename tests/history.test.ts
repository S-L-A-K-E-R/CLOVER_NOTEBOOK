import test from "node:test";
import assert from "node:assert/strict";
import {
  currentStep,
  describeStep,
  goBack,
  historyLimit,
  lineCounts,
  record,
  stepDetail,
  stepTarget,
  takeSnapshots,
  type HistoryStep,
} from "../src/history.ts";
import { cell, type Doc } from "../src/model.ts";

const doc = (name: string, source = "", id = name): Doc => ({
  id,
  name,
  source,
});
const told = (steps: HistoryStep[]) =>
  steps.map((s) => {
    const { title, file } = describeStep(s);
    return title.replace("<b>{file}</b>", file);
  });

test("each change of the files becomes a line that says what happened", () => {
  const a = doc("a.c", "1\n2");
  let steps = record([], [], [a]);
  const renamed = { ...a, name: "b.c" };
  steps = record(steps, [a], [renamed]);
  const moved = { ...a, name: "src/b.c" };
  steps = record(steps, [renamed], [moved]);
  const edited = { ...moved, source: "1\n3\n4" };
  steps = record(steps, [moved], [edited]);
  steps = record(steps, [edited], []);
  assert.deepEqual(told(steps), [
    "Deleted b.c",
    "Edited b.c",
    "Moved b.c",
    "Renamed b.c",
    "Created a.c",
  ]);
  assert.deepEqual([steps[1].added, steps[1].removed], [2, 1]);
  assert.equal(stepDetail(steps[2]), "from the top folder to src");
  assert.equal(stepDetail(steps[3]), "from a.c");
  assert.equal(steps[0].file, edited);
});

test("opening, running and reordering files adds nothing", () => {
  const notebook: Doc = { ...doc("n.ccnb"), cells: [cell("code", "x")] };
  const ran = {
    ...notebook,
    cells: [{ ...notebook.cells![0], output: { text: "1", series: [] } }],
  };
  const steps: HistoryStep[] = [];
  assert.equal(record(steps, [notebook], [notebook]), steps);
  assert.equal(record(steps, [notebook], [ran]), steps);
});

test("typing stays one line, and the state before it can be reached", () => {
  const versions = ["a", "a\nb", "a\nb\nc"].map((s) => doc("a.c", s));
  let steps = record([], [versions[0]], [versions[1]], undefined, 0);
  steps = record(steps, [versions[1]], [versions[2]], undefined, 60_000);
  assert.deepEqual(told(steps), ["Edited a.c", "Before changes to a.c"]);
  assert.equal(steps[0].added, 2);
  assert.equal(steps[1].file.source, "a");
  // Typing it back leaves no trace of a change.
  const undone = record(steps, [versions[2]], [versions[0]], undefined, 61_000);
  assert.deepEqual(told(undone), ["Before changes to a.c"]);
  const later = record(steps, [versions[2]], [versions[1]], undefined, 121_000);
  assert.equal(later.length, 3);
});

test("going back keeps the version from before, with its newest outputs", () => {
  const code = cell("code", "x");
  const first: Doc = { ...doc("n.ccnb"), cells: [code] };
  const second: Doc = { ...first, cells: [{ ...code, source: "y" }] };
  let steps = record([], [first], [second]);
  const ran: Doc = {
    ...second,
    cells: [{ ...second.cells![0], output: { text: "42", series: [] } }],
  };
  const back = goBack(ran, steps[1]);
  steps = record(steps, [ran], [back], { kind: "restored", back: 5 });
  assert.equal(steps[0].kind, "restored");
  assert.equal(steps[1].file.cells![0].output?.text, "42");
  assert.equal(back.cells![0].source, "x");
  // Looking at one more line replaces the first look.
  const again = goBack(back, steps[1]);
  steps = record(steps, [back], [again], { kind: "restored" });
  assert.deepEqual(told(steps), [
    "Restored n.ccnb",
    "Edited n.ccnb",
    "Before changes to n.ccnb",
  ]);
  assert.equal(currentStep(steps, again), steps[0]);
});

test("going back keeps the present name and everything else about the contents", () => {
  const old: Doc = {
    ...doc("old.c", "a"),
    format: { eol: "\r\n" } as Doc["format"],
  };
  const now = { ...doc("new.c", "b", "old.c") };
  const [, start] = record([], [old], [{ ...old, source: "b" }]);
  assert.equal(stepTarget([now], start), now);
  assert.deepEqual(goBack(now, start), { ...old, name: "new.c" });
  const bytes = { ...doc("p.png"), bytes: new Uint8Array([1, 2]) };
  const [step] = record([], [], [bytes]);
  assert.deepEqual(goBack(now, step).bytes, bytes.bytes);
});

test("a replaced file goes back in its successor, a deleted one does not", () => {
  const old = doc("a.c", "old", "1");
  const next = doc("a.c", "new", "2");
  const [step, ...rest] = record([], [old], [next], { kind: "imported" });
  assert.equal(step.kind, "replaced");
  assert.equal(rest.length, 0);
  assert.equal(stepTarget([next], step), next);
  const [deleted] = record([], [old], []);
  assert.equal(stepTarget([next], deleted), undefined);
});

test("many files at once share a line", () => {
  const files = Array.from({ length: 12 }, (_, i) => doc(`src/${i}.c`, "x"));
  const steps = record([], [], files, { kind: "imported" });
  assert.deepEqual(told(steps), ["Imported 12 files"]);
  assert.equal(stepDetail(steps[0]), "0.c and 11 more");
  // The first edit of one of them still has a version to go back to.
  const edited = { ...files[0], source: "y" };
  const next = record(steps, files, [edited, ...files.slice(1)]);
  assert.equal(next[1].kind, "start");
  assert.equal(next[1].file, files[0]);
});

test("edits never push out snapshots, deletions or older saved versions", () => {
  const legacy: HistoryStep = { id: "1", when: 0, file: doc("old.c") };
  let steps = takeSnapshots([legacy], [doc("s.c")]);
  steps = record(steps, [doc("d.c")], []);
  let before = doc("a.c");
  for (let i = 0; i < 200; i++) {
    const after = doc("a.c", "x".repeat(50_000) + i);
    steps = record(steps, [before], [after], undefined, i * 200_000);
    before = after;
  }
  assert.ok(steps.length <= 63);
  assert.deepEqual(told(steps.slice(-3)), [
    "Deleted d.c",
    "Snapshot of s.c",
    "Saved version of old.c",
  ]);
  const files = Array.from({ length: 30 }, (_, i) => doc(i + ".c"));
  steps = record(steps, files, []);
  assert.equal(steps.filter((s) => s.keep).length, historyLimit);
  assert.equal(steps[0].file, files.at(-1));
});

test("large files keep the last two lines only", () => {
  const [a, b, c] = ["a", "b", "c"].map((s) =>
    doc("big.txt", s.repeat(3 * 1024 * 1024)),
  );
  let steps = record([], [a], [b], undefined, 0);
  steps = record(steps, [b], [c], undefined, 1e9);
  assert.deepEqual(
    steps.map((s) => s.file),
    [c, b],
  );
});

test("a symbol rename keeps the version before it", () => {
  const [a, b] = [doc("a.c", "int x;"), doc("a.c", "int y;")];
  const steps = record([], [a], [b], {
    kind: "symbol",
    detail: "x → y",
    keep: true,
  });
  assert.deepEqual(told(steps), [
    "Renamed symbol in a.c",
    "Before changes to a.c",
  ]);
  assert.deepEqual([steps[0].keep, steps[1].keep], [undefined, true]);
});

test("lines are counted wherever they changed", () => {
  assert.deepEqual(
    lineCounts(doc("a", "1\n2\n3\n4"), doc("a", "0\n1\n3\n4\n5")),
    { added: 2, removed: 1 },
  );
});
