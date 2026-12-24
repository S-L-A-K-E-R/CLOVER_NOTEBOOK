import { t } from "./i18n/translate";
// Which files are images, and a reader for the ones browsers cannot show.

// Formats that every browser reads by itself, with their media types.
const browserTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  bmp: "image/bmp",
};
const extension = (name: string) =>
  name.match(/\.([^./]+)$/)?.[1].toLowerCase() ?? "";

export const imageType = (name: string): string | undefined =>
  browserTypes[extension(name)];
// PPM and its gray and black-and-white relatives, which C programs often write.
export const isPixmap = (name: string) => /^p[pgbn]m$/.test(extension(name));
export const isImage = (name: string) => !!imageType(name) || isPixmap(name);

export type Pixels = {
  width: number;
  height: number;
  // Red, green, blue and opacity of each pixel, from the top left.
  data: Uint8ClampedArray<ArrayBuffer>;
};
// Browsers stop drawing a canvas beyond about this size.
const maxSide = 16384;

const isSpace = (byte: number) => byte === 32 || (byte >= 9 && byte <= 13);
const isDigit = (byte: number) => byte >= 48 && byte <= 57;

// Reads PBM, PGM and PPM files, both as numbers (P1 to P3) and as raw bytes
// (P4 to P6). Its errors are for people debugging the program that wrote them.
export function readPixmap(bytes: Uint8Array): Pixels {
  const kind = bytes[0] === 80 ? bytes[1] - 48 : 0;
  if (!(kind >= 1 && kind <= 6))
    throw Error(t("A PPM, PGM or PBM file must start with P1 to P6."));
  let at = 2;
  function skipSpace() {
    for (; at < bytes.length; at++) {
      if (bytes[at] === 35) while (at < bytes.length && bytes[at] !== 10) at++;
      else if (!isSpace(bytes[at])) return;
    }
  }
  // Undefined at the end of the file.
  function number(what: string) {
    skipSpace();
    if (at >= bytes.length) return undefined;
    const start = at;
    let value = 0;
    while (isDigit(bytes[at])) value = value * 10 + bytes[at++] - 48;
    if (at === start)
      throw Error(
        t("The {what} is not a whole number (at byte {at}).", { what, at }),
      );
    return value;
  }
  function header(what: string) {
    const value = number(what);
    if (!value) throw Error(t("The {what} is missing or zero.", { what }));
    return value;
  }

  const width = header("width"),
    height = header("height");
  if (width > maxSide || height > maxSide)
    throw Error(
      t(
        "This image is {width} × {height}. Clover shows up to {maxSide} pixels on each side.",
        { width, height, maxSide },
      ),
    );
  const bits = kind === 1 || kind === 4;
  const max = bits ? 1 : header(t("largest color value"));
  if (max > 65535) throw Error(t("The largest color value is above 65535."));
  const channels = kind === 3 || kind === 6 ? 3 : 1;
  const count = width * height * channels;

  // Check the size before reserving memory for what the header claims.
  const raw = kind > 3;
  if (raw) at++; // One space separates the header from the pixels.
  const wide = max > 255 ? 2 : 1;
  const rowBytes = Math.ceil(width / 8);
  const needed = kind === 4 ? rowBytes * height : raw ? count * wide : count;
  const left = Math.max(0, bytes.length - at);
  if (left < needed)
    throw Error(
      raw
        ? t(
            "The file ends early: {width} × {height} needs {needed} bytes of pixels, but it has {left}.",
            { width, height, needed, left },
          )
        : t("The file ends early: {width} × {height} needs {count} values.", {
            width,
            height,
            count,
          }),
    );

  function sample(index: number) {
    if (kind === 4) {
      const x = index % width,
        row = (index - x) / width;
      return (bytes[at + row * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
    }
    if (raw)
      return wide === 1
        ? bytes[at + index]
        : bytes[at + index * 2] * 256 + bytes[at + index * 2 + 1];
    let value: number | undefined;
    if (kind === 1) {
      // Its digits may follow each other without spaces.
      skipSpace();
      value = at < bytes.length ? bytes[at++] - 48 : undefined;
      if (value !== undefined && value !== 0 && value !== 1)
        throw Error(
          t("Pixels must be 0 or 1 (at byte {value}).", { value: at - 1 }),
        );
    } else value = number(t("color value"));
    if (value === undefined)
      throw Error(
        t(
          "The file ends early: {width} × {height} needs {count} values, but it has {index}.",
          { width, height, count, index },
        ),
      );
    return value;
  }

  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0, out = 0; index < count; out += 4) {
    for (let channel = 0; channel < channels; channel++) {
      const value = (sample(index++) * 255) / max;
      // In a black-and-white image, 1 is black.
      data[out + channel] = bits ? 255 - value : value;
    }
    if (channels === 1) data[out + 1] = data[out + 2] = data[out];
    data[out + 3] = 255;
  }
  return { width, height, data };
}
