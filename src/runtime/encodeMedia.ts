// Turns pixels and samples from a program's memory into PNG and WAV files.
import { zlibSync } from "fflate";

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
const ascii = (text: string) =>
  Uint8Array.from(text, (character) => character.charCodeAt(0));

// Pixels hold 1 (gray), 2 (gray, alpha), 3 (RGB) or 4 (RGBA) bytes.
export function encodePng(
  pixels: Uint8Array,
  width: number,
  height: number,
  channels: number,
) {
  const stride = width * channels;
  const rows = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const from = y * stride,
      to = y * (stride + 1);
    // Each row stores its difference to the pixel on the left (filter 1),
    // which compresses photos and gradients far better than plain bytes.
    rows[to] = 1;
    for (let i = 0; i < stride; i++)
      rows[to + 1 + i] =
        pixels[from + i] - (i < channels ? 0 : pixels[from + i - channels]);
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, [0, 4, 2, 6][channels - 1]], 8);
  const chunks = [
    ["IHDR", header],
    ["IDAT", zlibSync(rows, { level: 6 })],
    ["IEND", new Uint8Array()],
  ] as const;
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const size = chunks.reduce((sum, [, data]) => sum + data.length + 12, 8);
  const png = new Uint8Array(size);
  const out = new DataView(png.buffer);
  png.set(signature);
  let at = 8;
  for (const [type, data] of chunks) {
    out.setUint32(at, data.length);
    png.set(ascii(type), at + 4);
    png.set(data, at + 8);
    const end = at + 8 + data.length;
    out.setUint32(end, crc32(png.subarray(at + 4, end)));
    at = end + 4;
  }
  return png;
}

// 16-bit WAV, which every browser can play and save
export function encodeWav(
  samples: Float32Array,
  channels: number,
  rate: number,
) {
  const wav = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(wav.buffer);
  wav.set(ascii("RIFF"), 0);
  view.setUint32(4, wav.length - 8, true);
  wav.set(ascii("WAVEfmt "), 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  wav.set(ascii("data"), 36);
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    const level = Number.isNaN(sample) ? 0 : Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(level * 32767), true);
  });
  return wav;
}

export function toBase64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
