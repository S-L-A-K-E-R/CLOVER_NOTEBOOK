import assert from "node:assert/strict";
import test from "node:test";
import { imageType, isImage, isPixmap, readPixmap } from "../src/images.ts";

const text = (source: string) => new TextEncoder().encode(source);
const raw = (header: string, ...pixels: number[]) =>
  Uint8Array.from([...text(header), ...pixels]);
// Red, green and blue of every pixel, without the opacity.
const colors = (bytes: Uint8Array) => {
  const { data } = readPixmap(bytes);
  assert.ok(data.every((value, i) => i % 4 !== 3 || value === 255));
  return [...data].filter((_, i) => i % 4 !== 3);
};

test("images are recognized by extension in any case", () => {
  assert.equal(imageType("assets/Photo.JPG"), "image/jpeg");
  assert.equal(imageType("a.webp"), "image/webp");
  assert.ok(isPixmap("out/render.PPM") && isPixmap("mask.pbm"));
  for (const name of ["png", "a.png/list.c", "ppm.c", "a.svg", "Makefile"])
    assert.ok(!isImage(name), name);
});

test("the text and raw forms of a color image give the same pixels", () => {
  const pixels = [255, 0, 0, 0, 128, 255];
  assert.deepEqual(
    colors(text("P3 # made by hand\n2 1\n# largest\n255\n255 0 0\n0 128 255")),
    pixels,
  );
  assert.deepEqual(colors(raw("P6\n2 1\n255\n", ...pixels)), pixels);
});

test("values are scaled from their largest value, up to two bytes each", () => {
  assert.deepEqual(
    colors(text("P2 3 1 15 0 5 15")),
    [0, 0, 0, 85, 85, 85, 255, 255, 255],
  );
  assert.deepEqual(
    colors(raw("P5 2 1 65535\n", 255, 255, 0, 0)),
    [255, 255, 255, 0, 0, 0],
  );
  // A program that writes too large a value gets the brightest color.
  assert.deepEqual(colors(text("P2 1 1 15 99")), [255, 255, 255]);
});

test("black-and-white rows are packed, and 1 is black", () => {
  const black = [0, 0, 0],
    white = [255, 255, 255];
  assert.deepEqual(colors(text("P1 3 1\n101")), [...black, ...white, ...black]);
  // Each row starts on a new byte.
  const { width, height, data } = readPixmap(
    raw("P4\n9 2\n", 0x80, 0x00, 0x00, 0x80),
  );
  assert.deepEqual([width, height], [9, 2]);
  const dark = [...Array(18).keys()].filter((i) => data[i * 4] === 0);
  assert.deepEqual(dark, [0, 17]);
});

test("broken files explain what is wrong", () => {
  const cases: [Uint8Array, RegExp][] = [
    [text(""), /must start with P1 to P6/],
    [text("P7\n1 1"), /must start with P1 to P6/],
    [text("P3\n2"), /height is missing/],
    [text("P3\n0 4 255"), /width is missing or zero/],
    [text("P3\n2.5 4 255"), /height is not a whole number/],
    [text("P3 1 1 70000 1 2 3"), /above 65535/],
    [text("P3 2 1 255 1 2 3 4 5"), /needs 6 values/],
    [text("P3 2 1 255  1 2 3 4 5  "), /needs 6 values, but it has 5/],
    [text("P3 1 1 255 1 -2 3"), /color value is not a whole number/],
    [text("P1 2 1 12"), /must be 0 or 1/],
    [raw("P6 2 1 255\n", 1, 2, 3), /needs 6 bytes of pixels, but it has 3/],
    // Must not reserve memory for a size that only the header claims.
    [raw("P6 16000 16000 255\n", 1), /needs 768000000 bytes/],
    [text("P1 999999999 1 1"), /up to 16384 pixels/],
  ];
  for (const [bytes, message] of cases)
    assert.throws(() => readPixmap(bytes), message);
});
