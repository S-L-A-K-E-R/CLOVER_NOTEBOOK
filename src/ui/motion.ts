import { flushSync } from "react-dom";

// Shared motion for everything that opens, closes or changes place.
//
// State always changes at once and only the picture catches up, so focus,
// shortcuts and clicks never wait for an animation. React removes an element
// immediately. What still fades or slides out is an inert copy of it, which
// deletes itself when it is done.

// Milliseconds. Keep in step with the variables in motion.css.
const enterTime = 170;
const leaveTime = 120;
const easing = "cubic-bezier(0.2, 0.8, 0.2, 1)";

// Elements in the largest panel that is copied with its content.
const copyLimit = 3000;

type Edge = "left" | "right" | "bottom";

export function motionAllowed() {
  return (
    document.visibilityState === "visible" &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Panels present when a workspace first appears should not slide in. App marks
// its root once that first render is done.
const started = (node: Element) => !!node.closest(".app[data-ready]");

const shown = (node: Element) => node.getClientRects().length > 0;

// Clones what the user sees, including state that cloneNode leaves behind.
// Must run while the original is still in the document.
function copyOf(node: HTMLElement) {
  // A long outline or log takes longer to copy than the copy is on screen.
  // Its empty frame is enough to show where it went.
  const whole = node.getElementsByTagName("*").length <= copyLimit;
  const copy = node.cloneNode(whole) as HTMLElement;
  const originals = whole
    ? [node, ...node.querySelectorAll<HTMLElement>("*")]
    : [node];
  const copies = [copy, ...copy.querySelectorAll<HTMLElement>("*")];
  const scrolled: [HTMLElement, number, number][] = [];
  originals.forEach((from, i) => {
    const to = copies[i];
    // Lookups by id must keep finding the real element.
    to.removeAttribute("id");
    to.removeAttribute("name");
    to.removeAttribute("data-cell");
    if (from.scrollTop || from.scrollLeft)
      scrolled.push([to, from.scrollLeft, from.scrollTop]);
    // By name, because an element of another window has classes of its own.
    if (from.localName === "canvas") {
      const canvas = from as HTMLCanvasElement;
      if (canvas.width && canvas.height)
        (to as HTMLCanvasElement).getContext("2d")?.drawImage(canvas, 0, 0);
    }
    if (from.localName === "select")
      (to as HTMLSelectElement).selectedIndex = (
        from as HTMLSelectElement
      ).selectedIndex;
  });
  copy.classList.add("leaving");
  copy.inert = true;
  copy.ariaHidden = "true";
  return {
    copy,
    restoreScroll() {
      for (const [element, left, top] of scrolled)
        element.scrollTo({ left, top, behavior: "instant" });
    },
  };
}

function enter(node: HTMLElement, frames: PropertyIndexedKeyframes) {
  if (motionAllowed()) node.animate(frames, { duration: enterTime, easing });
}

function leave(
  node: HTMLElement,
  frames: PropertyIndexedKeyframes,
  place: (copy: HTMLElement) => void = (copy) => node.before(copy),
) {
  if (!motionAllowed()) return;
  const { copy, restoreScroll } = copyOf(node);
  place(copy);
  restoreScroll();
  const animation = copy.animate(frames, {
    duration: leaveTime,
    easing,
    fill: "forwards",
  });
  animation.onfinish = animation.oncancel = () => copy.remove();
}

// Fades start from the current look in case the element was still arriving.
const fadeFrom = (node: Element) => [
  getComputedStyle(node).opacity || "1",
  "0",
];

// `fade`, `pop` and `rise` are ref callbacks. They animate the element
// in, and React runs the function they return right before removing it.
const asRef =
  (motion: (node: HTMLElement) => () => void) => (node: HTMLElement | null) => {
    if (!node) return;
    // Shown again while still closing: replace the copy, so that the same
    // element is never on screen twice.
    for (const old of node.parentElement!.querySelectorAll(":scope > .leaving"))
      if (old.className === `${node.className} leaving`) old.remove();
    return motion(node);
  };

export const fade = asRef((node) => {
  enter(node, { opacity: [0, 1] });
  return () => {
    if (shown(node)) leave(node, { opacity: fadeFrom(node) });
  };
});

// Menus do not grow, so their buttons are where they seem to be from the start.
function popIn(node: HTMLElement) {
  enter(node, { opacity: [0, 1], translate: ["0 -4px", "0"] });
}
function popOut(node: HTMLElement) {
  if (shown(node)) leave(node, { opacity: fadeFrom(node) });
}
export const pop = asRef((node) => {
  popIn(node);
  return () => popOut(node);
});

export const rise = asRef((node) => {
  enter(node, { opacity: [0, 1], translate: ["0 10px", "0"] });
  return () => {
    if (shown(node))
      leave(node, { opacity: fadeFrom(node), translate: ["0", "0 6px"] });
  };
});

export function dialogIn(node: HTMLDialogElement) {
  // One dialog replaces another without both being on screen.
  for (const old of node.ownerDocument.querySelectorAll("dialog.leaving"))
    old.remove();
  if (!motionAllowed()) return;
  enter(node, { opacity: [0, 1], scale: [0.96, 1] });
  node.animate(
    { opacity: [0, 1] },
    { duration: enterTime, easing, pseudoElement: "::backdrop" },
  );
}

// A dialog leaves the browser's top layer as soon as it closes, so its copy
// and backdrop are placed over the app at the same position.
export function dialogOut(node: HTMLDialogElement) {
  const page = node.ownerDocument;
  const app = page.querySelector(".app");
  if (!app || !motionAllowed() || !shown(node)) return;
  const { left, top, width, height } = node.getBoundingClientRect();
  const backdrop = page.createElement("div");
  backdrop.className = "leaving leaving-backdrop";
  app.append(backdrop);
  const dim = backdrop.animate(
    { opacity: [1, 0] },
    { duration: leaveTime, easing, fill: "forwards" },
  );
  dim.onfinish = dim.oncancel = () => backdrop.remove();
  leave(node, { opacity: fadeFrom(node), scale: [1, 0.98] }, (copy) => {
    // Code that checks for an open dialog must not find the copy.
    copy.removeAttribute("open");
    Object.assign(copy.style, {
      left: left + "px",
      top: top + "px",
      width: width + "px",
      height: height + "px",
    });
    app.append(copy);
  });
}

// A docked panel slides past the edge it is attached to. The negative margin
// lets its neighbor grow or shrink along with it. On the left, the clip keeps
// the panel from covering the navigation rail.
const margins = {
  left: "marginLeft",
  right: "marginRight",
  bottom: "marginBottom",
} as const;

function slideFrames(edge: Edge, from: number, to: number) {
  const frames: PropertyIndexedKeyframes = {
    [margins[edge]]: [from + "px", to + "px"],
  };
  if (edge === "left")
    frames.clipPath = [from, to].map((x) => `inset(0 0 0 ${-x}px)`);
  return frames;
}
const lengthOf = (node: HTMLElement, edge: Edge) =>
  edge === "bottom" ? node.offsetHeight : node.offsetWidth;
const marginOf = (node: HTMLElement, edge: Edge) =>
  parseFloat(getComputedStyle(node)[margins[edge]]) || 0;

function slideIn(node: HTMLElement, edge: Edge) {
  if (!started(node) || !shown(node)) return;
  let from = -lengthOf(node, edge);
  // Reopened while still closing: turn around instead of starting over.
  for (const old of node.parentElement!.querySelectorAll<HTMLElement>(
    `:scope > .leaving[data-edge="${edge}"]`,
  )) {
    from = Math.max(from, marginOf(old, edge));
    old.remove();
  }
  enter(node, slideFrames(edge, from, 0));
}
function slideOut(node: HTMLElement, edge: Edge) {
  if (!shown(node)) return;
  const frames = slideFrames(edge, marginOf(node, edge), -lengthOf(node, edge));
  leave(node, frames, (copy) => {
    copy.dataset.edge = edge;
    node.before(copy);
  });
}

export function sidebarMotion(node: HTMLElement) {
  slideIn(node, "left");
  return () => slideOut(node, "left");
}

// The terminal can change position while it is open, so look again on leaving.
export function terminalMotion(node: HTMLElement) {
  const edge = (): Edge | undefined => {
    if (node.ownerDocument !== document) return;
    if (getComputedStyle(node).position === "fixed") return;
    const { flexDirection } = getComputedStyle(node.parentElement!);
    return flexDirection === "row" ? "right" : "bottom";
  };
  const from = edge();
  if (from) slideIn(node, from);
  else popIn(node);
  return () => {
    const to = edge();
    if (to) slideOut(node, to);
    else popOut(node);
  };
}

const easingUntil = new WeakMap<HTMLElement, number>();

// Lets the width of a bar ease for the change that is about to happen. At any
// other time, such as while the window is resized, it has to follow at once.
export function easeWidth(node: HTMLElement) {
  clearTimeout(easingUntil.get(node));
  node.dataset.easing = "";
  easingUntil.set(
    node,
    window.setTimeout(() => delete node.dataset.easing, enterTime + 20),
  );
}

// Unrolls a section below its heading, and rolls it up again.
export function rollDown(node: HTMLElement) {
  if (!shown(node)) return;
  const { height, paddingTop, paddingBottom } = getComputedStyle(node);
  // Reopened while still closing: continue from the height it had reached.
  const old = node.previousElementSibling;
  const closing = old?.classList.contains("leaving");
  const from = closing ? getComputedStyle(old!).height : "0px";
  if (closing) old!.remove();
  enter(node, {
    height: [from, height],
    paddingTop: ["0px", paddingTop],
    paddingBottom: ["0px", paddingBottom],
    opacity: [0, 1],
    overflow: ["clip", "clip"],
  });
}
export function rollUp(node: HTMLElement) {
  if (!shown(node)) return;
  const { height, paddingTop, paddingBottom } = getComputedStyle(node);
  leave(node, {
    height: [height, "0px"],
    paddingTop: [paddingTop, "0px"],
    paddingBottom: [paddingBottom, "0px"],
    opacity: fadeFrom(node),
    overflow: ["clip", "clip"],
  });
}

// Applies a change that resizes the whole window. Everything takes its new size
// at once, so quick repeated clicks land where the user aims.
export function resizeAll(update: () => void) {
  const root = document.documentElement;
  root.dataset.settling = "";
  flushSync(update);
  // Reading a style makes the new sizes final before transitions return.
  void root.offsetWidth;
  delete root.dataset.settling;
}

// The same, softened by a short fade of the new layout.
export function relayout(update: () => void) {
  resizeAll(update);
  const app = document.querySelector<HTMLElement>(".app");
  if (app) enter(app, { opacity: [0.35, 1] });
}

// Lets the open terminal travel to its new position.
export function moveTerminal(update: () => void) {
  if (
    !motionAllowed() ||
    !document.startViewTransition ||
    !document.querySelector(".app:not(:has(dialog[open])) .terminal")
  )
    return update();
  const transition = document.startViewTransition(() => flushSync(update));
  // A newer transition may skip this one. The update has still been applied.
  transition.ready.catch(() => {});
}

const registered = new Set<string>();
let colors: Animation | undefined;

// Moves the theme's color variables from their current values to `next`. The
// page stays live, unlike in a view transition, which would swallow clicks.
export function blendColors(root: HTMLElement, next: Record<string, string>) {
  const now = getComputedStyle(root);
  const frames: PropertyIndexedKeyframes = {};
  for (const [name, value] of Object.entries(next)) {
    const from = now.getPropertyValue(name);
    if (from && from !== value && CSS.supports("color", value))
      frames[name] = [from, value];
  }
  colors?.cancel();
  if (!motionAllowed() || !Object.keys(frames).length) return;
  for (const name of Object.keys(frames)) {
    if (registered.has(name)) continue;
    // Browsers can only blend variables that are known to hold a color.
    CSS.registerProperty?.({
      name,
      syntax: "<color>",
      inherits: true,
      initialValue: "transparent",
    });
    registered.add(name);
  }
  // Buttons would otherwise ease a second time after every step.
  root.dataset.settling = "";
  colors = root.animate(frames, { duration: enterTime, easing });
  colors.onfinish = () => delete root.dataset.settling;
}

// Fades a copy of an item that React has already removed.
export function fadeRemoved(
  node: HTMLElement,
  container: HTMLElement,
  at: { left: number; top: number; width: number; height: number },
) {
  leave(node, { opacity: [1, 0] }, (copy) => {
    Object.assign(copy.style, {
      position: "absolute",
      margin: "0",
      left: at.left + "px",
      top: at.top + "px",
      width: at.width + "px",
      height: at.height + "px",
    });
    container.append(copy);
  });
}

export function fadeIn(node: HTMLElement, from = "0") {
  enter(node, { opacity: [from, "1"] });
}

export function glide(node: HTMLElement, x: number, y: number) {
  node.animate(
    { translate: [`${x}px ${y}px`, "0px 0px"] },
    { id: "glide", duration: enterTime, easing },
  );
}
export function stopGliding(node: HTMLElement) {
  for (const animation of node.getAnimations())
    if (animation.id === "glide") animation.cancel();
}

export function resize(node: HTMLElement, from: number, to: number) {
  if (from !== to)
    enter(node, {
      height: [from + "px", to + "px"],
      overflow: ["clip", "clip"],
    });
}
