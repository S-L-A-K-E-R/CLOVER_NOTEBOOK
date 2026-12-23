// Where the pages of a PDF are, one below the other. Only the pages near the
// visible part are drawn, so this has to work without looking at the page.

export type Size = { width: number; height: number };
export type Box = Size & { top: number };
export type Layout = Size & { pages: Box[] };

/** Space around and between pages, in CSS pixels. */
export const pageGap = 14;
export const smallestScale = 0.1;
const largestScale = 5;
// Browsers cannot scroll further than about 17 million pixels.
const tallest = 15_000_000;

export const zoomSteps = [
  0.1, 0.25, 0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5,
];
// Leave room for rounding, so that a step always changes the size.
export const larger = (scale: number, most: number) =>
  scale * 1.01 < most
    ? Math.min(most, zoomSteps.find((s) => s > scale * 1.01) ?? most)
    : undefined;
export const smaller = (scale: number) =>
  zoomSteps.findLast((s) => s < scale * 0.99);

/** The largest scale at which a browser can still scroll to the last page. */
export function maximumScale(sizes: Size[]) {
  const height = sizes.reduce((sum, size) => sum + size.height, 0);
  return Math.min(largestScale, (tallest - sizes.length * pageGap) / height);
}

/** The scale at which the widest page fills `space`. */
export function widthScale(sizes: Size[], space: number) {
  const widest = sizes.reduce((most, size) => Math.max(most, size.width), 1);
  return Math.max(smallestScale, (space - 2 * pageGap) / widest);
}

/** Places pages on whole device pixels, which keeps their text sharp. */
export function layoutPages(
  sizes: Size[],
  scale: number,
  pixelRatio = 1,
): Layout {
  const snap = (length: number) =>
    Math.max(1, Math.round(length * scale * pixelRatio)) / pixelRatio;
  let top = pageGap;
  let widest = 0;
  const pages = sizes.map((size) => {
    const page = { top, width: snap(size.width), height: snap(size.height) };
    top += page.height + pageGap;
    widest = Math.max(widest, page.width);
    return page;
  });
  return { pages, width: widest + 2 * pageGap, height: top };
}

/** The last page that starts at or above `y`. */
export function pageAt({ pages }: Layout, y: number) {
  let low = 0;
  let high = pages.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (pages[middle].top <= y) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** The page to name as the current one. */
export function currentPage(layout: Layout, top: number, viewport: number) {
  if (top <= 0) return 0;
  // The last pages can be too short to ever reach the upper part.
  if (top + viewport >= layout.height - 1) return layout.pages.length - 1;
  return pageAt(layout, top + viewport / 3);
}
