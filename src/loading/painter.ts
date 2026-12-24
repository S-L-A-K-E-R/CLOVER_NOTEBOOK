import { characterAt, type Grid } from "./grid.ts";
import type { Look } from "./look.ts";
import { clamp } from "./math.ts";

// Shows a grid on a canvas. Every character is drawn once in every color it
// can have, and then only copied. A frame copies only the cells that changed.
// A tiny second canvas, stretched over the first, makes bright areas glow.

const levels = 14;
const font = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
// One cell of the glow covers this many characters.
const glowColumns = 4;
const glowRows = 2;

type Rgb = number[];
const rgb = (color: string): Rgb =>
  [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
const blend = (from: Rgb, to: Rgb, amount: number) =>
  from.map((n, i) => Math.round(n + (to[i] - n) * amount));
const css = (color: Rgb) => `rgb(${color.join(" ")})`;
const sum = (color: Rgb) => color.reduce((a, b) => a + b);

/** The size of one character in CSS pixels, for a window of this width. */
export function characterSize(width: number) {
  const across = clamp(width / 270, 6, 14);
  return { width: across, height: across * 1.9 };
}

export function createPainter(
  canvas: HTMLCanvasElement,
  glow: HTMLCanvasElement,
  { columns, rows }: Grid,
  look: Look,
  scale: number,
  size = characterSize(innerWidth),
) {
  // Whole pixels keep the copies sharp.
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  canvas.width = columns * width;
  canvas.height = rows * height;
  canvas.style.width = canvas.width / scale + "px";
  canvas.style.height = canvas.height / scale + "px";
  const context = canvas.getContext("2d", { alpha: false })!;

  const bg = rgb(look.bg);
  const accent = rgb(look.accent);
  const fg = rgb(look.fg);
  const dark = sum(bg) < sum(fg);
  // The brightest cells turn toward white, or toward the text on light themes.
  const peak = blend(accent, dark ? [255, 255, 255] : fg, dark ? 0.8 : 0.55);
  const green = (t: number) =>
    t < 0.62
      ? blend(bg, accent, 0.08 + (t / 0.62) * 0.8)
      : blend(accent, peak, (t - 0.62) / 0.38);
  const plain = (t: number) => blend(bg, fg, 0.1 + 0.9 * t);
  const colors = [green, plain].flatMap((ramp) =>
    Array.from({ length: levels }, (_, i) => css(ramp(i / (levels - 1)))),
  );

  const atlas = document.createElement("canvas");
  atlas.width = 95 * width;
  atlas.height = colors.length * height;
  const letters = atlas.getContext("2d", { alpha: false })!;
  letters.fillStyle = css(bg);
  letters.fillRect(0, 0, atlas.width, atlas.height);
  letters.font = `600 ${width / 0.6}px ${font}`;
  letters.textAlign = "center";
  letters.textBaseline = "middle";
  colors.forEach((color, line) => {
    letters.fillStyle = color;
    for (let i = 1; i < 95; i++) {
      letters.save();
      letters.beginPath();
      letters.rect(i * width, line * height, width, height);
      letters.clip();
      const character = String.fromCharCode(32 + i);
      // In some fonts and sizes an underscore hangs below its cell.
      const below = letters.measureText(character).actualBoundingBoxDescent;
      letters.fillText(
        character,
        (i + 0.5) * width,
        line * height + Math.min(height / 2, height - Math.ceil(below)),
      );
      letters.restore();
    }
  });
  context.fillStyle = css(bg);
  context.fillRect(0, 0, canvas.width, canvas.height);

  glow.width = Math.ceil(columns / glowColumns);
  glow.height = Math.ceil(rows / glowRows);
  glow.style.width = canvas.style.width;
  glow.style.height = canvas.style.height;
  const glowContext = glow.getContext("2d")!;
  const haze = glowContext.createImageData(glow.width, glow.height);
  for (let i = 0; i < haze.data.length; i += 4) haze.data.set(accent, i);
  const sums = new Float32Array(glow.width * glow.height);
  const strength = dark ? 105 : 45;

  const shown = new Int32Array(columns * rows);
  return (grid: Grid) => {
    sums.fill(0);
    for (let i = 0, row = 0; row < rows; row++) {
      const glowRow = Math.floor(row / glowRows) * glow.width;
      for (let column = 0; column < columns; column++, i++) {
        const light = grid.light[i];
        sums[glowRow + ((column / glowColumns) | 0)] += light * light;
        const character = characterAt(grid, i) - 32;
        const line = character
          ? grid.tone[i] * levels + Math.round(clamp(light) * (levels - 1))
          : 0;
        const cell = line * 95 + character;
        if (cell === shown[i]) continue;
        shown[i] = cell;
        context.drawImage(
          atlas,
          character * width,
          line * height,
          width,
          height,
          column * width,
          row * height,
          width,
          height,
        );
      }
    }
    for (let i = 0; i < sums.length; i++)
      haze.data[i * 4 + 3] = (sums[i] / (glowColumns * glowRows)) * strength;
    glowContext.putImageData(haze, 0, 0);
  };
}
