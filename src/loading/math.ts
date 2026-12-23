/** Random numbers that are the same every time for the same seed. */
export function randomFrom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Random = ReturnType<typeof randomFrom>;

/** A fixed random number from 0 to 1 for every cell. */
export function noiseAt(i: number) {
  let t = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
}

export const clamp = (x: number, low = 0, high = 1) =>
  x < low ? low : x > high ? high : x;

/** Goes smoothly from 0 to 1 while `x` goes from `from` to `to`. */
export function smooth(from: number, to: number, x: number) {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** From 0 to 1, slightly too far and back, like a leaf that opens. */
export function unfold(t: number) {
  const back = clamp(t) - 1;
  return 1 + 2.4 * back ** 3 + 1.4 * back ** 2;
}

/** A band of light that crosses the picture again and again. */
export function band(position: number, width: number) {
  return Math.exp(-((position / width) ** 2));
}
