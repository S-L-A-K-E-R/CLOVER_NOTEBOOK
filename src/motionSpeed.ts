// How long animations take, as a multiple of their usual length. In the order
// of the slider in Settings.
const lengths = {
  "Very slow": 4,
  Slow: 2,
  Normal: 1,
  Fast: 0.5,
  Instant: 0,
};

export type MotionSpeed = keyof typeof lengths;
export const motionSpeeds = Object.keys(lengths) as MotionSpeed[];
export const defaultMotionSpeed: MotionSpeed = "Normal";

export const motionScale = (speed: MotionSpeed) => lengths[speed];

// Saved settings can come from another version, so only accept known speeds.
export function restoreMotionSpeed(value: unknown) {
  return motionSpeeds.find((speed) => speed === value) ?? defaultMotionSpeed;
}
