import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { mediaLimits, readPictures } from "../src/media.ts";
import { cell, MAX_FILE, newDoc, serialize, type Doc } from "../src/model.ts";
import { encodePng, encodeWav, toBase64 } from "../src/runtime/encodeMedia.ts";
import { mediaRecorder } from "../src/runtime/mediaRecorder.ts";

// Undo the PNG steps, to compare with the pixels that went in.
function decodePng(png: Uint8Array) {
  const data = Buffer.from(png);
  assert.equal(data.toString("latin1", 1, 4), "PNG");
  const width = data.readUInt32BE(16),
    height = data.readUInt32BE(20),
    channels = [1, 0, 3, 0, 2, 0, 4][data[25]];
  const length = data.readUInt32BE(33);
  assert.equal(data.toString("latin1", 37, 41), "IDAT");
  const rows = inflateSync(data.subarray(41, 41 + length));
  const pixels: number[] = [];
  const stride = width * channels;
  for (let y = 0; y < height; y++) {
    assert.equal(rows[y * (stride + 1)], 1);
    for (let i = 0; i < stride; i++)
      pixels.push(
        (rows[y * (stride + 1) + 1 + i] +
          (i < channels ? 0 : pixels[pixels.length - channels])) &
          255,
      );
  }
  return { width, height, channels, pixels };
}

test("PNG files keep every pixel for 1 to 4 channels", () => {
  for (const channels of [1, 2, 3, 4]) {
    const pixels = Uint8Array.from(
      { length: 5 * 3 * channels },
      (_, i) => (i * 73) % 256,
    );
    assert.deepEqual(decodePng(encodePng(pixels, 5, 3, channels)), {
      width: 5,
      height: 3,
      channels,
      pixels: [...pixels],
    });
  }
  // The checksum of the empty end chunk is the same in every PNG file.
  const end = encodePng(new Uint8Array(1), 1, 1, 1).slice(-4);
  assert.deepEqual([...end], [0xae, 0x42, 0x60, 0x82]);
});

test("WAV files limit loud samples and turn NaN into silence", () => {
  const wav = Buffer.from(
    encodeWav(Float32Array.of(0, 0.5, 2, -2, NaN, -0.5), 2, 8000),
  );
  assert.equal(wav.toString("latin1", 0, 4), "RIFF");
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt32LE(24), 8000);
  assert.equal(wav.readUInt32LE(28), 32000);
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((i) => wav.readInt16LE(44 + i * 2)),
    [0, 16384, 32767, -32767, 0, -16383],
  );
});

test("base64 works across the pieces it is made of", () => {
  const bytes = Uint8Array.from({ length: 70_001 }, (_, i) => i % 256);
  assert.equal(toBase64(bytes), Buffer.from(bytes).toString("base64"));
});

test("wrong sizes and pointers explain what to correct", () => {
  const memory = new ArrayBuffer(65536);
  const media = mediaRecorder(() => memory);
  assert.throws(() => media.picture("", 8, 0, 4, 3), /size from 1 to 4096/);
  assert.throws(() => media.picture("", 8, 4, 4, 5), /channels/);
  assert.throws(() => media.picture("", 0, 4, 4, 3), /pointer/);
  assert.throws(() => media.picture("", 65000, 40, 40, 3), /pointer/);
  assert.throws(() => media.sound("", 16, 10, 3, 8000), /channels/);
  assert.throws(() => media.sound("", 16, 10, 1, 100), /rate/);
  assert.throws(() => media.sound("", 16, 0, 1, 8000), /at least one/);
  assert.throws(() => media.sound("", 18, 10, 1, 8000), /float/);
  assert.throws(() => media.sound("", 16, 1e6, 1, 8000), /pointer/);
  assert.equal(media.sound("", 16, 4000, 1, 8000).seconds, 0.5);
  assert.throws(() => {
    for (;;) media.picture("", 8, 1, 1, 1);
  }, /up to 24 pictures/);
  media.nextCell();
  assert.equal(media.picture("", 8, 1, 1, 1).width, 1);
  assert.throws(() => {
    for (;;) media.sound("", 16, 1, 1, 8000);
  }, /up to 24 sounds/);
});

const png = toBase64(encodePng(new Uint8Array(4), 2, 2, 1));
const picture = { title: "Dots", width: 2, height: 2, png };
const notebook = (outputs: Partial<NonNullable<Doc["cells"]>[0]["output"]>[]) =>
  ({
    ...newDoc("a.ccnb"),
    cells: outputs.map((output) => ({
      ...cell("code", "main"),
      output: { text: "", series: [], ...output },
    })),
  }) as Doc;

test("saved pictures must be PNG data of a sensible size", () => {
  assert.deepEqual(readPictures([{ ...picture, extra: 1 }]), [picture]);
  for (const change of [
    { png: "<svg onload=alert(1)>" },
    { png: png + '"><script>' },
    { width: 0 },
    { height: 1e9 },
    { title: "x".repeat(513) },
  ])
    assert.throws(() => readPictures([{ ...picture, ...change }]), /Invalid/);
});

test("notebooks keep charts and pictures when saved and opened again", () => {
  const charts = [
    {
      kind: "heatmap" as const,
      name: 'a "values": [\n1\n]',
      columns: 2,
      values: [1, null, -2.5e-7, 4],
    },
  ];
  const text = serialize(notebook([{ charts, pictures: [picture] }]));
  assert.match(text, /"values": \[1,null,-2.5e-7,4\]/);
  const { output } = newDoc("a.ccnb", text).cells![0];
  assert.deepEqual(output!.charts, charts);
  assert.deepEqual(output!.pictures, [picture]);
  assert.equal(serialize(newDoc("b.ccnb", text)), text);
});

test("a notebook full of pictures and charts can still be imported", () => {
  const large = (length: number) => ({
    ...picture,
    png: (png.replace(/=+$/, "") + "A".repeat(length)).slice(0, length),
  });
  const values = Array(65536).fill(-123.456);
  const heatmap = { kind: "heatmap" as const, name: "h", columns: 256, values };
  const file = notebook([
    { pictures: [large(1_000_000), large(mediaLimits.saved)] },
    ...Array.from({ length: 5 }, () => ({ charts: [heatmap] })),
    { text: "end", pictures: [large(900_000), picture] },
  ]);
  const text = serialize(file);
  assert.ok(text.length < MAX_FILE, String(text.length));
  const { cells } = newDoc("a.ccnb", text);
  assert.equal(cells![0].output!.pictures!.length, 1);
  assert.equal(cells![6].output!.text, "end");
  // Saving a file must not remove anything from the open notebook.
  assert.equal(file.cells![0].output!.pictures!.length, 2);
});
