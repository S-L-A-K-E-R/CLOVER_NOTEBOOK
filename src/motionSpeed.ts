// How long animations take, as a multiple of their usual length. In the order
// of the slider in Settings.
const lengths = {
  "Very slow": 6,
  Slow: 3,
  Normal: 1,
  Fast: 0.5,
  Instant: 0,
};

export type MotionSpeed = keyof typeof lengths;
export const motionSpeeds = Object.keys(lengths) as MotionSpeed[];
export const defaultMotionSpeed: MotionSpeed = "Normal";

export const motionScale = (speed: MotionSpeed) => lengths[speed];

// A quick start feels responsive, but most of the movement is then over in a
// moment, however long the rest takes. Slower speeds also start gently.
export const motionEasing = (speed: MotionSpeed) =>
  lengths[speed] > 1
    ? "cubic-bezier(0.45, 0, 0.3, 1)"
    : "cubic-bezier(0.2, 0.8, 0.2, 1)";

// Saved settings can come from another version, so only accept known speeds.
export function restoreMotionSpeed(value: unknown) {
  return motionSpeeds.find((speed) => speed === value) ?? defaultMotionSpeed;
}
