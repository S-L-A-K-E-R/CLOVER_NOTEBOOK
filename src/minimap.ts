// Where things go in the minimap, the small preview beside the scrollbar.
// Everything here is plain numbers and text. src/ui/Minimap.ts draws it.

// Both in percent. No transparency and a size of 100 are the usual look.
export type MinimapLook = { transparency: number; size: number };
export const defaultMinimapLook: MinimapLook = { transparency: 0, size: 100 };
export const minimapRanges = {
  // Fully transparent would only waste the room. View > Minimap hides it.
  transparency: { min: 0, max: 90, step: 10 },
  size: { min: 50, max: 200, step: 25 },
};

// Saved settings can come from another version, so only accept known values.
export function restoreMinimapLook(saved: unknown): MinimapLook {
  const look = { ...defaultMinimapLook };
  for (const key of ["transparency", "size"] as const) {
    const value: unknown = (saved as Partial<MinimapLook> | undefined)?.[key];
    const { min, max, step } = minimapRanges[key];
    if (
      typeof value === "number" &&
      value >= min &&
      value <= max &&
      (value - min) % step === 0
    )
      look[key] = value;
  }
  return look;
}

export type MapView = {
  // In pixels of the real page
  contentHeight: number;
  viewHeight: number;
  scrollTop: number;
  mapHeight: number;
  // Size of the map compared to the real content
  scale: number;
};

const scrollRange = ({ contentHeight, viewHeight }: MapView) =>
  Math.max(0, contentHeight - viewHeight);
// How far the slider can move. A map that is longer than the window scrolls
// too, slowly enough that the slider reaches its end with the content.
const sliderRange = ({
  contentHeight,
  viewHeight,
  mapHeight,
  scale,
}: MapView) =>
  Math.max(0, Math.min(mapHeight, contentHeight * scale) - viewHeight * scale);

export function mapLayout(view: MapView) {
  const range = scrollRange(view);
  const part = range ? Math.min(1, Math.max(0, view.scrollTop / range)) : 0;
  return {
    // The part of the map above the window
    offset:
      part * Math.max(0, view.contentHeight * view.scale - view.mapHeight),
    // Nothing to show when everything is visible
    slider: range
      ? { top: part * sliderRange(view), height: view.viewHeight * view.scale }
      : undefined,
  };
}

const clampScroll = (view: MapView, top: number) =>
  Math.min(scrollRange(view), Math.max(0, top));

// The scroll position that puts the clicked place in the middle of the window.
export function scrollToPoint(view: MapView, y: number) {
  const place = (y + mapLayout(view).offset) / view.scale;
  return clampScroll(view, place - view.viewHeight / 2);
}

export function scrollByDrag(view: MapView, from: number, distance: number) {
  const travel = sliderRange(view);
  if (!travel) return from;
  return clampScroll(view, from + (distance * scrollRange(view)) / travel);
}

// A word in one color, measured in characters.
export type Run = { column: number; length: number; color: string };
export type Span = { from: number; to: number; color: string };

// Splits a line into its colored words. Spans are in order, and the text
// between them gets the plain color.
export function lineRuns(
  text: string,
  spans: Span[],
  tabSize: number,
  plain = "code",
) {
  const runs: Run[] = [];
  let column = 0,
    span = 0,
    current: Run | undefined;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\t") {
      column += tabSize - (column % tabSize);
      current = undefined;
      continue;
    }
    if (/\s/.test(char)) {
      column++;
      current = undefined;
      continue;
    }
    while (span < spans.length && spans[span].to <= i) span++;
    const color = spans[span]?.from <= i ? spans[span].color : plain;
    if (current?.color === color) current.length++;
    else runs.push((current = { column, length: 1, color }));
    column++;
  }
  return runs;
}
