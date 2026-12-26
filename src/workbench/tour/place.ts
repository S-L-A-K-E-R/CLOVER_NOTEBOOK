export type Box = { left: number; top: number; width: number; height: number };
type Size = { width: number; height: number };

/** The smallest box around all of these. */
export function around(boxes: Box[]): Box | undefined {
  if (!boxes.length) return;
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  return {
    left,
    top,
    width: Math.max(...boxes.map((box) => box.left + box.width)) - left,
    height: Math.max(...boxes.map((box) => box.top + box.height)) - top,
  };
}

/**
 * Where the card of the tour goes: next to what it explains, without covering
 * it if there is room anywhere, and always whole on the page.
 */
export function placeCard(
  target: Box | undefined,
  card: Size,
  page: Size,
  {
    gap,
    beside = false,
    reversed = false,
  }: { gap: number; beside?: boolean; reversed?: boolean },
) {
  const maxLeft = page.width - card.width - gap;
  const maxTop = page.height - card.height - gap;
  const keepIn = (value: number, max: number) =>
    Math.max(gap, Math.min(value, max));
  if (!target)
    return {
      left: (page.width - card.width) / 2,
      top: (page.height - card.height) / 2,
    };
  const alignedTop = keepIn(target.top, maxTop);
  const centered = keepIn(
    target.left + (target.width - card.width) / 2,
    maxLeft,
  );
  const right = { left: target.left + target.width + gap, top: alignedTop };
  const left = { left: target.left - card.width - gap, top: alignedTop };
  const below = { left: centered, top: target.top + target.height + gap };
  const above = { left: centered, top: target.top - card.height - gap };
  const sides = reversed ? [left, right] : [right, left];
  const places = beside ? [...sides, below, above] : [below, above, ...sides];
  return (
    places.find(
      (place) =>
        place.left >= gap &&
        place.left <= maxLeft &&
        place.top >= gap &&
        place.top <= maxTop,
    ) ?? { left: centered, top: maxTop }
  );
}
