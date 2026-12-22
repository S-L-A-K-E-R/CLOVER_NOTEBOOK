import assert from "node:assert/strict";
import test from "node:test";
import {
  columnLetters,
  describeColumns,
  detectSeparator,
  filterRows,
  hasHeader,
  isCsv,
  isNumber,
  parseCsv,
  unevenRows,
} from "../src/csv.ts";

const values = (source: string, separator = ",") =>
  parseCsv(source, separator).rows.map((row) => row.values);

test("CSV values keep their exact text", () => {
  assert.deepEqual(values("a,b\n 1 ,\n"), [
    ["a", "b"],
    [" 1 ", ""],
  ]);
  assert.deepEqual(values("a,b\n1,2"), values("a,b\n1,2\n"));
  assert.deepEqual(values(""), []);
  assert.deepEqual(values("a\n\nb\n"), [["a"], [""], ["b"]]);
  assert.deepEqual(values("a;b,c", ";"), [["a", "b,c"]]);
});

test("CSV quotes protect separators, quotes and line breaks", () => {
  const csv = parseCsv('"a, b","say ""hi"""\n"two\nlines",x\nlast,""\n', ",");
  assert.deepEqual(csv.rows, [
    { line: 1, values: ["a, b", 'say "hi"'] },
    { line: 2, values: ["two\nlines", "x"] },
    { line: 4, values: ["last", ""] },
  ]);
  assert.equal(csv.openQuote, undefined);
  assert.deepEqual(values('5" pipe,"a"b\n'), [['5" pipe', "ab"]]);
});

test("a CSV quote that is never closed is reported, not lost", () => {
  const csv = parseCsv('a,b\n1,"open\n2,3\n', ",");
  assert.equal(csv.openQuote, 2);
  assert.deepEqual(csv.rows[1].values, ["1", "open\n2,3\n"]);
  assert.equal(parseCsv('"', ",").openQuote, 1);
});

test("the CSV separator is found from the contents", () => {
  assert.equal(detectSeparator("a,b\n1,2\n"), ",");
  assert.equal(detectSeparator("x;y\n1,5;2,5\n"), ";");
  assert.equal(detectSeparator("1,5;2,5\n3,5;4,5\n"), ";");
  assert.equal(detectSeparator("a\tb\n1, 2\t3\n"), "\t");
  assert.equal(detectSeparator("a|b\n1|2\n"), "|");
  assert.equal(detectSeparator('name,note\nx,"a;b"\ny,c;d\n'), ",");
  assert.equal(detectSeparator("one column\n"), ",");
  assert.equal(detectSeparator(""), ",");
});

test("CSV headers, numbers and columns are recognized", () => {
  assert.ok(hasHeader(parseCsv("t,v\n0,1\n", ",")));
  assert.ok(!hasHeader(parseCsv("0,1\n2,3\n", ",")));
  assert.ok(!hasHeader(parseCsv("only,row\n", ",")));
  for (const number of ["1", "-2.5e-3", ".5", "1,5", "12 %", "nan", "-inf"])
    assert.ok(isNumber(number), number);
  for (const text of ["", "1a", "2026-12-22", "-", "e5"])
    assert.ok(!isNumber(text), text);

  const { rows } = parseCsv("1,x,\n22,,\n3,long,,extra\n", ",");
  assert.deepEqual(describeColumns(rows, ["id", "", "empty"]), [
    { name: "id", length: 2, numeric: true },
    { name: "B", length: 4, numeric: false },
    { name: "empty", length: 5, numeric: false },
    { name: "D", length: 5, numeric: false },
  ]);
  assert.deepEqual([0, 25, 26, 701, 702].map(columnLetters), [
    "A",
    "Z",
    "AA",
    "ZZ",
    "AAA",
  ]);
});

test("uneven CSV rows are found and rows can be filtered", () => {
  const csv = parseCsv("a,b\n1,2\n\n3\n4,5,6\n", ",");
  assert.deepEqual(
    unevenRows(csv).map((row) => row.line),
    [4, 5],
  );
  assert.deepEqual(
    filterRows(csv.rows, "A").map((row) => row.line),
    [1],
  );
  assert.equal(filterRows(csv.rows, ""), csv.rows);
  assert.ok(isCsv("data/Results.CSV") && isCsv("a.tsv") && !isCsv("csv"));
});

test("a CSV file at the size limit is read quickly", () => {
  const source = "1,2,3,4\n".repeat(500_000);
  const start = performance.now();
  const { rows } = parseCsv(source, detectSeparator(source));
  assert.equal(rows.length, 500_000);
  assert.equal(describeColumns(rows).length, 4);
  assert.ok(performance.now() - start < 5000);
});
