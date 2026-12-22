import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findBytes,
  parseBytes,
  parseOffset,
  scrollToRow,
  valuesAt,
  visibleRows,
} from "../src/hex.ts";

test("offsets are read as hex, with or without 0x", () => {
  assert.equal(parseOffset("1F0"), 0x1f0);
  assert.equal(parseOffset(" 0x10 "), 16);
  assert.equal(parseOffset("10"), 16);
  for (const text of ["", "0x", "-1", "1G", "1 0"])
    assert.equal(parseOffset(text), undefined, text);
});

test("bytes can be typed in the usual notations", () => {
  const elf = Uint8Array.of(0x7f, 0x45);
  for (const text of ["7F 45", "7f45", "0x7F, 0x45", " 7F,45 "])
    assert.deepEqual(parseBytes(text), elf, text);
  for (const text of ["", "7", "7F 4", "7 F4 5", "xy", "0x"])
    assert.equal(parseBytes(text), undefined, text);
});

test("find goes both ways and continues from the other end", () => {
  const bytes = Uint8Array.of(1, 2, 3, 1, 2, 1);
  const pattern = Uint8Array.of(1, 2);
  assert.equal(findBytes(bytes, pattern, 0), 0);
  assert.equal(findBytes(bytes, pattern, 1), 3);
  assert.equal(findBytes(bytes, pattern, 4), 0);
  assert.equal(findBytes(bytes, pattern, 5), 0);
  assert.equal(findBytes(bytes, pattern, 2, true), 0);
  assert.equal(findBytes(bytes, pattern, -1, true), 3);
  assert.equal(findBytes(bytes, pattern, 5, true), 3);
  assert.equal(findBytes(bytes, Uint8Array.of(2, 2), 0), -1);
  assert.equal(findBytes(bytes, new Uint8Array(7), 0), -1);
  assert.equal(findBytes(bytes, new Uint8Array(), 0), -1);
});

test("values match what C reads, in both byte orders", () => {
  const values = (bytes: Uint8Array, offset: number, little: boolean) =>
    Object.fromEntries(
      valuesAt(bytes, offset, little).map(({ type, value }) => [type, value]),
    );
  // A view into a larger buffer, as unzipped files are.
  const bytes = Uint8Array.of(
    9,
    0xff,
    0xfe,
    0xff,
    0xff,
    0,
    0,
    0,
    0x80,
  ).subarray(1);
  assert.deepEqual(values(bytes, 0, true), {
    int8_t: "-1",
    uint8_t: "255",
    int16_t: "-257",
    uint16_t: "65279",
    int32_t: "-257",
    uint32_t: "4294967039",
    int64_t: "-9223372032559808769",
    uint64_t: "9223372041149742847",
    float: "NaN",
    double: "-2.121995664e-314",
  });
  assert.equal(values(bytes, 0, false).uint16_t, "65534");
  const short = values(bytes, 6, true);
  assert.equal(short.uint16_t, "32768");
  assert.equal(short.int32_t, undefined);
  assert.equal(short.double, undefined);

  const float = new Uint8Array(4);
  for (const [value, text] of [
    [0.1, "0.1"],
    [16777216, "16777216"],
    [1 / 3, "0.33333334"],
    [-0, "-0"],
    [Infinity, "Infinity"],
  ] as const) {
    new DataView(float.buffer).setFloat32(0, value, true);
    assert.equal(values(float, 0, true).float, text);
  }
});

test("only the rows near the view are drawn", () => {
  const scroller = { rows: 1000, rowHeight: 20, viewport: 400 };
  assert.deepEqual(visibleRows(scroller, 0), {
    height: 20000,
    first: 0,
    end: 28,
    shift: 0,
  });
  assert.deepEqual(visibleRows(scroller, 2000), {
    height: 20000,
    first: 92,
    end: 128,
    shift: 1840,
  });
  assert.equal(scrollToRow(scroller, 2000, 110), 2000);
  assert.equal(scrollToRow(scroller, 2000, 50), 1000);
  assert.equal(scrollToRow(scroller, 2000, 120), 2020);
});

test("a file taller than browsers allow can still be scrolled to its end", () => {
  const scroller = { rows: 600_000, rowHeight: 60, viewport: 900 };
  const { height } = visibleRows(scroller, 0);
  assert.ok(height < 17_000_000);
  const bottom = scrollToRow(scroller, 0, scroller.rows - 1);
  assert.ok(Math.abs(bottom - (height - scroller.viewport)) < 1);
  const { first, end, shift } = visibleRows(scroller, bottom);
  assert.equal(end, scroller.rows);
  // The last row ends where the scrollable area does.
  assert.ok(Math.abs(shift + (end - first) * scroller.rowHeight - height) < 1);
});
