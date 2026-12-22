// Reading a file as raw bytes, for the hex viewer. Nothing here needs a browser.

export const toHex = (byte: number) =>
  byte.toString(16).toUpperCase().padStart(2, "0");
export const offsetLabel = (offset: number) =>
  offset.toString(16).toUpperCase().padStart(8, "0");
export const hexText = (bytes: Uint8Array) =>
  Array.from(bytes, toHex).join(" ");

export const isPrintable = (byte: number) => byte >= 0x20 && byte < 0x7f;
export const asciiText = (byte: number) =>
  isPrintable(byte) ? String.fromCharCode(byte) : ".";

// Offsets are read as hex, with or without 0x, because the viewer shows them so.
export function parseOffset(text: string) {
  const digits = text.trim().replace(/^0x/i, "");
  return /^[\da-f]{1,12}$/i.test(digits) ? parseInt(digits, 16) : undefined;
}

// Accepts "7F 45", "7f45" and "0x7F, 0x45".
export function parseBytes(text: string) {
  const digits = text
    .replace(/0x/gi, " ")
    .replace(/[\s,]+/g, " ")
    .trim();
  if (!/^(?:[\da-f]{2} ?)+$/i.test(digits)) return undefined;
  return Uint8Array.from(digits.match(/[\da-f]{2}/gi)!, (pair) =>
    parseInt(pair, 16),
  );
}

// The match nearest to `from` in the given direction, continuing from the other
// end of the file. Returns -1 when there is none.
export function findBytes(
  bytes: Uint8Array,
  pattern: Uint8Array,
  from: number,
  backward = false,
) {
  const last = bytes.length - pattern.length;
  if (!pattern.length || last < 0) return -1;
  const matches = (start: number) =>
    pattern.every((byte, i) => bytes[start + i] === byte);
  const step = backward ? -1 : 1;
  let start = from < 0 ? last : from > last ? (backward ? last : 0) : from;
  for (let checked = 0; checked <= last; checked++) {
    if (bytes[start] === pattern[0] && matches(start)) return start;
    start += step;
    if (start < 0) start = last;
    else if (start > last) start = 0;
  }
  return -1;
}

// The fewest digits that still name this exact float.
function floatText(value: number) {
  if (!Number.isFinite(value) || value === 0) return numberText(value);
  for (let digits = 1; digits < 9; digits++) {
    const short = Number(value.toPrecision(digits));
    if (Math.fround(short) === value) return numberText(short);
  }
  return numberText(Number(value.toPrecision(9)));
}
const numberText = (value: number) =>
  Object.is(value, -0) ? "-0" : String(value);

const types: [
  name: string,
  size: number,
  read: (view: DataView, little: boolean) => string,
][] = [
  ["int8_t", 1, (v) => String(v.getInt8(0))],
  ["uint8_t", 1, (v) => String(v.getUint8(0))],
  ["int16_t", 2, (v, little) => String(v.getInt16(0, little))],
  ["uint16_t", 2, (v, little) => String(v.getUint16(0, little))],
  ["int32_t", 4, (v, little) => String(v.getInt32(0, little))],
  ["uint32_t", 4, (v, little) => String(v.getUint32(0, little))],
  ["int64_t", 8, (v, little) => String(v.getBigInt64(0, little))],
  ["uint64_t", 8, (v, little) => String(v.getBigUint64(0, little))],
  ["float", 4, (v, little) => floatText(v.getFloat32(0, little))],
  ["double", 8, (v, little) => numberText(v.getFloat64(0, little))],
];

// What a C program would read at an offset, for each type. The value is missing
// when the file ends too early.
export function valuesAt(bytes: Uint8Array, offset: number, little: boolean) {
  return types.map(([type, size, read]) => ({
    type,
    value:
      offset + size <= bytes.length
        ? read(
            new DataView(bytes.buffer, bytes.byteOffset + offset, size),
            little,
          )
        : undefined,
  }));
}

// Browsers limit how tall an element can be, to about 17 million px in Firefox.
// Beyond this height, the scroll bar covers more than one px of rows per px.
const maxHeight = 15_000_000;
const extraRows = 8;

type Scroller = { rows: number; rowHeight: number; viewport: number };

function scale({ rows, rowHeight, viewport }: Scroller) {
  const full = rows * rowHeight;
  const height = Math.min(full, maxHeight);
  const ratio = full > height ? (full - viewport) / (height - viewport) : 1;
  return { height, ratio };
}

// Which rows to draw, and how far down to draw the first one.
export function visibleRows(scroller: Scroller, scrollTop: number) {
  const { rows, rowHeight, viewport } = scroller;
  const { height, ratio } = scale(scroller);
  const top = scrollTop * ratio;
  const first = Math.max(0, Math.floor(top / rowHeight) - extraRows);
  const end = Math.min(
    rows,
    Math.ceil((top + viewport) / rowHeight) + extraRows,
  );
  return { height, first, end, shift: scrollTop - top + first * rowHeight };
}

// The smallest scroll that shows a row completely.
export function scrollToRow(
  scroller: Scroller,
  scrollTop: number,
  row: number,
) {
  const { rowHeight, viewport } = scroller;
  const { ratio } = scale(scroller);
  const top = scrollTop * ratio;
  const start = row * rowHeight;
  if (start < top) return start / ratio;
  const end = start + rowHeight - viewport;
  return end > top ? end / ratio : scrollTop;
}
