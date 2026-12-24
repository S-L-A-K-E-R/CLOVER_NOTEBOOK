// The clover on the title page, drawn with characters like the loading screen.

const shades = " .:-=+*#%@";
const [columns, lines] = [92, 46];

// The four hearts of the logo. Zero or less is inside a heart whose tip is at
// the center and that points along `along`.
function heart(along: number, across: number) {
  const x = across * 1.02;
  const y = along * 1.12 - 1.24;
  const round = x * x + y * y - 1;
  return round ** 3 - x * x * y ** 3;
}

/** Lines of characters, each with a brightness from 0 (empty) to 9. */
export function asciiClover() {
  return Array.from({ length: lines }, (_, line) =>
    Array.from({ length: columns }, (_, column) => {
      // A character is about twice as high as it is wide.
      const x = ((column + 0.5) / columns - 0.5) * 5;
      const y = ((line + 0.5) / lines - 0.5) * 5;
      const vertical = Math.abs(y) > Math.abs(x);
      const depth = -heart(
        vertical ? Math.abs(y) : Math.abs(x),
        vertical ? x : y,
      );
      if (depth <= 0) return 0;
      // Light comes from the upper left. A vein runs through every leaf, and
      // the edge is bright, so that the four stay apart.
      const light = 0.66 - 0.11 * (x + y);
      const vein = Math.min(1, 0.35 + Math.abs(vertical ? x : y) * 3.4);
      const edge = depth < 0.16 ? 1.25 : 0.72 + 0.2 * Math.sin(depth * 7);
      return Math.max(1, Math.min(9, Math.round(9 * light * vein * edge)));
    }),
  );
}
export const shade = (brightness: number) => shades[brightness];
