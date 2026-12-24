/** Whether an element is laid out from right to left, as in Arabic. */
export const isReversed = (node: Element = document.documentElement) =>
  getComputedStyle(node).direction === "rtl";

/**
 * How far a horizontal movement goes in the reading direction. Moving right is
 * forward in English and backward in Arabic.
 */
export const forward = (pixels: number, node?: Element) =>
  isReversed(node) ? -pixels : pixels;

/** Whether an arrow key points forward or backward in the reading direction. */
export function arrowDirection(key: string, node?: Element) {
  if (key !== "ArrowLeft" && key !== "ArrowRight") return;
  return (key === "ArrowRight") !== isReversed(node) ? "forward" : "backward";
}
