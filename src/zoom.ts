// The interface zoom, in percent of the size Clover picks for the window.
export const defaultZoom = 100;
export const zoomLevels = [70, 80, 90, 100, 110, 125, 150, 175, 200];

export type ZoomChange = "in" | "out" | "reset";

// Returns the same value at either end of the range.
export function changeZoom(zoom: number, change: ZoomChange) {
  if (change === "reset") return defaultZoom;
  const next =
    change === "in"
      ? zoomLevels.find((level) => level > zoom)
      : zoomLevels.findLast((level) => level < zoom);
  return next ?? zoom;
}

// Saved settings can come from another version, so only accept known levels.
export function restoreZoom(value: unknown) {
  return typeof value === "number" && zoomLevels.includes(value)
    ? value
    : defaultZoom;
}

// JetBrains shortcuts. They leave the browser's own Ctrl zoom alone.
export function zoomShortcut(
  e: Pick<
    KeyboardEvent,
    "altKey" | "shiftKey" | "ctrlKey" | "metaKey" | "key" | "code"
  >,
): ZoomChange | undefined {
  if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
  // Layouts move these characters and macOS replaces them, so check both the
  // character and the physical key.
  if (["+", "="].includes(e.key) || ["Equal", "NumpadAdd"].includes(e.code))
    return "in";
  if (
    ["-", "_"].includes(e.key) ||
    ["Minus", "NumpadSubtract"].includes(e.code)
  )
    return "out";
  if (e.code === "Digit0") return "reset";
}
