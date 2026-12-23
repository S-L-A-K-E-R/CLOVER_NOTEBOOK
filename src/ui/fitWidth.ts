import { easeWidth } from "./motion";
import { interfaceScale, rem } from "./scale";
import { createWidestRows } from "./VisibleRows";

/** The narrowest side panel, at design size. All title buttons still fit. */
export const minimumWidth = 188;

export function setPanelWidth(panel: HTMLElement, pixels: number) {
  const width = Math.min(innerWidth * 0.45, pixels) / interfaceScale();
  panel.style.setProperty("--sw", rem(Math.max(minimumWidth, width)));
}

// The width at which no name in the panel is cut off. Text that can wrap, such
// as a description, only needs its longest word. fitWidth.css has the limits.
function contentWidth(panel: HTMLElement) {
  createWidestRows();
  // Browsers disagree on whether this width includes a scrollbar.
  const scrollbars = [...panel.children].map((part) =>
    part instanceof HTMLElement ? part.offsetWidth - part.clientWidth : 0,
  );
  panel.dataset.measuring = "";
  panel.style.width = "min-content";
  const { width } = panel.getBoundingClientRect();
  panel.style.removeProperty("width");
  delete panel.dataset.measuring;
  return Math.ceil(width) + Math.max(0, ...scrollbars);
}

/** Makes a side panel as wide as its names, but not below its usual width. */
export function fitWidth(panel: HTMLElement) {
  const before = panel.style.getPropertyValue("--sw");
  const content = contentWidth(panel);
  panel.style.removeProperty("--sw");
  const usual = panel.getBoundingClientRect().width;
  panel.style.setProperty("--sw", before);
  // Reading a size makes the old width the start of the animation.
  void panel.offsetWidth;
  easeWidth(panel);
  setPanelWidth(panel, Math.max(content, usual));
}
