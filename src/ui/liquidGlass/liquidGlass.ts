import { pop } from "../motion";
import { interfaceScale } from "../scale";
import { lensMap, type Lens } from "./lens";
import "./liquidGlass.css";

// Menus like thick, clear glass whose edge bends the page behind it. Settings
// turns them on.
//
// CSS alone gives every browser frosted glass. The bent edge needs an SVG
// filter over the page, which browsers offer in different ways:
// - Chromium accepts one in `backdrop-filter`.
// - Firefox drops it there, but can paint a live copy of any element with
//   `-moz-element()`, and that copy can be filtered.
// - Safari has neither and stays frosted.

const filterId = "liquid-lens";
// All in pixels at the normal interface size.
// Room around the copy, so that its blur does not fade at the edge. Also in
// liquidGlass.css.
const copyMargin = 16;
const bezel = 26;
const strength = 44;

const copiesElements = CSS.supports("background-image", "-moz-element(#a)");
const filtersBackdrop = "userAgentData" in navigator;

const svg = (name: string, attributes: Record<string, string | number>) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, String(value));
  return node;
};

// Menus open one at a time, so they share one filter.
let shownLens = "";
function shapeFilter(lens: Lens) {
  const scale = interfaceScale();
  const key = JSON.stringify([lens, scale]);
  if (key === shownLens && document.getElementById(filterId)) return;
  shownLens = key;
  const { pixels, columns, rows } = lensMap(lens);
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  canvas
    .getContext("2d")!
    .putImageData(new ImageData(pixels, columns, rows), 0, 0);
  const filter = svg("filter", {
    id: filterId,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    "color-interpolation-filters": "sRGB",
  });
  filter.append(
    svg("feImage", {
      href: canvas.toDataURL(),
      x: 0,
      y: 0,
      width: columns,
      height: rows,
      preserveAspectRatio: "none",
      result: "lens",
    }),
    svg("feDisplacementMap", {
      in: "SourceGraphic",
      in2: "lens",
      scale: 2 * strength * scale,
      xChannelSelector: "R",
      yChannelSelector: "G",
    }),
  );
  const old = document.getElementById(filterId);
  if (old) return old.replaceWith(filter);
  const holder = svg("svg", { width: 0, height: 0, "aria-hidden": "true" });
  holder.setAttribute("style", "position: absolute");
  holder.append(filter);
  document.body.append(holder);
}

// The parts of the page behind a menu. None when the menu is inside one of them,
// because an element cannot show a copy of something that it is part of itself.
// A native popover is painted above the page, so it never is.
function behind(menu: HTMLElement, app: Element) {
  const parts = [...app.children].filter(
    (part): part is HTMLElement =>
      part instanceof HTMLElement &&
      part.offsetWidth > 0 &&
      !part.matches(".curtain, .popover, .toast, .progress, dialog"),
  );
  const inside = parts.some((part) => part.contains(menu));
  return inside && !menu.matches(":popover-open") ? [] : parts;
}

// Numbers the parts, since Settings copies its sample while the page has ids.
let copied = 0;

function copyPage(menu: HTMLElement, parts: HTMLElement[]) {
  // From its layout, because it may still be moving into place.
  const zoom = Number(menu.style.scale) || 1;
  const place = getComputedStyle(menu);
  // A menu of the page has a place in the window. The sample in Settings has one
  // among its neighbors, and the window around it may still be growing.
  const fixed = place.position === "fixed";
  const left =
    (fixed ? parseFloat(place.left) : menu.offsetLeft) + menu.clientLeft * zoom;
  const top =
    (fixed ? parseFloat(place.top) : menu.offsetTop) + menu.clientTop * zoom;
  const margin = copyMargin * interfaceScale();
  const images: string[] = [];
  const positions: string[] = [];
  const sizes: string[] = [];
  for (const part of parts) {
    part.id ||= `behind-glass-${copied++}`;
    const at = fixed
      ? part.getBoundingClientRect()
      : {
          left: part.offsetLeft,
          top: part.offsetTop,
          width: part.offsetWidth,
          height: part.offsetHeight,
        };
    images.push(`-moz-element(#${CSS.escape(part.id)})`);
    positions.push(
      `${(at.left - left) / zoom + margin}px ${(at.top - top) / zoom + margin}px`,
    );
    sizes.push(`${at.width / zoom}px ${at.height / zoom}px`);
  }
  menu.style.setProperty("--behind", images.join());
  menu.style.setProperty("--behind-at", positions.join());
  menu.style.setProperty("--behind-size", sizes.join());
}

// Turns an open menu into a lens, where the setting and the browser allow it.
// Returns the function that stops following its size.
export function liquidGlass(menu: HTMLElement) {
  const app = menu.closest('[data-glass="liquid"]');
  // The terminal's own window has no filter, and its menu stays frosted.
  if (!app || menu.ownerDocument !== document) return;
  if (!copiesElements && !filtersBackdrop) return;
  const parts = copiesElements ? behind(menu, app) : [];
  if (copiesElements && !parts.length) return;
  function update() {
    // The lens would scroll away with a menu that does not fit the window.
    delete menu.dataset.lens;
    if (!menu.offsetWidth || menu.scrollHeight > menu.clientHeight) return;
    const margin = copiesElements ? copyMargin * interfaceScale() : 0;
    shapeFilter({
      width: copiesElements ? menu.clientWidth : menu.offsetWidth,
      height: copiesElements ? menu.clientHeight : menu.offsetHeight,
      radius: parseFloat(getComputedStyle(menu).borderTopLeftRadius) || 0,
      bezel: bezel * interfaceScale(),
      margin,
    });
    if (copiesElements) copyPage(menu, parts);
    menu.dataset.lens = copiesElements ? "copy" : "backdrop";
  }
  update();
  const observer = new ResizeObserver(update);
  for (const node of [menu, ...parts]) observer.observe(node);
  return () => observer.disconnect();
}

// `pop` from motion.ts for a menu that can be liquid glass.
export function popGlass(menu: HTMLElement | null) {
  if (!menu) return;
  const leave = pop(menu);
  const stop = liquidGlass(menu);
  return () => {
    // First, so that the menu fades out as glass.
    leave?.();
    stop?.();
  };
}
