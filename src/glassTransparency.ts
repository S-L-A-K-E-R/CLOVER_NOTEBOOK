// How much of the page shows through liquid glass menus, in percent. More than
// the maximum would leave text unreadable over code.
export const glassRange = { min: 0, max: 80, step: 5 };
export const defaultGlassTransparency = 35;

// Saved settings can come from another version, so only accept known values.
export function restoreGlassTransparency(saved: unknown) {
  const { min, max, step } = glassRange;
  return typeof saved === "number" &&
    saved >= min &&
    saved <= max &&
    (saved - min) % step === 0
    ? saved
    : defaultGlassTransparency;
}
