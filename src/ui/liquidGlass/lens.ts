// The shape of the lens, as an image for the SVG filter feDisplacementMap. Red
// and green say how far each point looks aside, horizontally and vertically,
// for the light to show there. 128 is straight ahead.

export type Lens = {
  width: number;
  height: number;
  radius: number;
  // How far the curved edge reaches inwards.
  bezel: number;
  // Straight glass added around the shape, for filters that need a margin.
  margin: number;
};

export function lensMap({ width, height, radius, bezel, margin }: Lens) {
  const columns = Math.round(width + 2 * margin);
  const rows = Math.round(height + 2 * margin);
  const pixels = new Uint8ClampedArray(columns * rows * 4);
  // Corners rounder than the bezel, or the light would break along a diagonal.
  const round = Math.min(Math.max(radius, bezel), width / 2, height / 2);
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const x = column + 0.5 - margin - width / 2;
      const y = row + 0.5 - margin - height / 2;
      const beyondX = Math.abs(x) - width / 2 + round;
      const beyondY = Math.abs(y) - height / 2 + round;
      const cornerX = Math.max(beyondX, 0);
      const cornerY = Math.max(beyondY, 0);
      const length = Math.hypot(cornerX, cornerY);
      // From the nearest edge, negative outside.
      const depth = round - length - Math.min(Math.max(beyondX, beyondY), 0);
      let bend = 0;
      if (
        length &&
        depth < bezel &&
        Math.max(Math.abs(x) - width / 2, Math.abs(y) - height / 2) <= 0
      )
        bend = Math.min(1, 1 - depth / bezel) ** 2 / length;
      const at = (row * columns + column) * 4;
      // Towards the middle, so nothing outside the glass is needed.
      pixels[at] = 128 - Math.sign(x) * cornerX * bend * 127;
      pixels[at + 1] = 128 - Math.sign(y) * cornerY * bend * 127;
      pixels[at + 2] = 128;
      pixels[at + 3] = 255;
    }
  return { pixels, columns, rows };
}
