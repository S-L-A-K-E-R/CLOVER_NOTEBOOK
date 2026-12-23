// The interface follows the root font size, set in scale.css.
const basePixels = 16;

/**
 * How much larger the interface is than its design size. Pass an element that
 * can be in the terminal's own window, which has a size of its own.
 */
export function interfaceScale(node: Element = document.documentElement) {
  const root = node.ownerDocument.documentElement;
  return parseFloat(getComputedStyle(root).fontSize) / basePixels;
}

/** A design size in px as a CSS length that scales with the interface. */
export function rem(pixels: number) {
  return `${pixels / basePixels}rem`;
}
