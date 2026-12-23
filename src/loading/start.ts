// The loading screen. vite.config.ts builds this file on its own and writes it
// into index.html, so that it runs before anything else is downloaded. It must
// stay small and must not import code of the app.
import { createGrid, type Grid } from "./grid.ts";
import css from "./loading.css?inline";
import { recallLook } from "./look.ts";
import { clamp, noiseAt, randomFrom, smooth } from "./math.ts";
import { characterSize, createPainter } from "./painter.ts";
import { previewedScene } from "./preview.ts";
import { scenes, shuffled, type SceneId } from "./scenes.ts";

// Most visits load faster than this and only see the logo.
const patience = 1000;
const frameTime = 1000 / 30;
const changing = 0.9;

const screen = document.getElementById("loading")!;
const root = document.getElementById("root")!;
const look = recallLook();
const preview = previewedScene(location.search);
const seed = (Math.random() * 2 ** 32) >>> 0;
const order = shuffled(randomFrom(seed));
const first = order.find((id) => id === preview);
if (first) order.unshift(...order.splice(order.indexOf(first), 1));
const still = () =>
  !look.motion || matchMedia("(prefers-reduced-motion: reduce)").matches;

for (const name of ["bg", "fg", "accent"] as const)
  document.documentElement.style.setProperty(`--loading-${name}`, look[name]);
screen.style.background = look.bg;
// The preview never starts the app, so it needs no help with a slow start.
if (preview !== undefined) dispatchEvent(new Event("clover-ready"));

let running = false;
let stopped = false;
let turn = 0;

function show() {
  if (stopped) return;
  running = true;
  const style = document.createElement("style");
  style.textContent = css;
  const canvas = document.createElement("canvas");
  const glow = document.createElement("canvas");
  canvas.ariaHidden = glow.ariaHidden = "true";
  const text = document.createElement("p");
  text.className = "loading-text";
  text.setAttribute("role", "status");
  const title = document.createElement("strong");
  title.textContent = "Loading";
  text.append(title);
  screen.append(style, canvas, glow, text);

  let grid: Grid;
  let paint: (grid: Grid) => void;
  let draw: (time: number) => void;
  let scene = scenes[order[0]];
  // Seconds since the scene started.
  let time = 0;
  let quiet: Float32Array;
  // Set once index.html offers help with a slow start, which needs more room.
  let helping = false;

  function open() {
    const id: SceneId = order[turn % order.length];
    scene = scenes[id];
    draw = scene.create(grid, randomFrom(seed + turn));
    screen.dataset.logo = scene.logo ? "shown" : "hidden";
    screen.dataset.scene = id;
    quiet = quietAreas(grid, scene.logo, helping);
  }
  function resize() {
    const size = characterSize(innerWidth);
    const scale = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(size.width * scale) / scale;
    const height = Math.round(size.height * scale) / scale;
    grid = createGrid(
      Math.ceil(innerWidth / width),
      Math.ceil(innerHeight / height),
      height / width,
    );
    paint = createPainter(canvas, glow, grid, look, scale);
    open();
    frame();
  }
  function frame() {
    if (helping !== !!document.getElementById("loading-help")) {
      helping = !helping;
      quiet = quietAreas(grid, scene.logo, helping);
    }
    grid.clear();
    if (still()) {
      draw(scene.still);
      settle(grid, quiet, 1);
    } else {
      draw(time);
      const left = scene.seconds - time;
      settle(grid, quiet, Math.min(time, left) / changing);
    }
    paint(grid);
  }
  function next() {
    turn++;
    time = 0;
    open();
    if (still()) frame();
  }

  resize();
  addEventListener("resize", () => {
    if (!stopped) resize();
  });
  if (preview !== undefined) addControls(next);

  let last = performance.now();
  let due = last;
  function step(now: number) {
    if (stopped) return;
    requestAnimationFrame(step);
    if (now < due - 2 || still()) return;
    // After a pause, such as a hidden tab, continue where it was.
    time += Math.min(0.1, (now - last) / 1000) / look.motion;
    last = now;
    if (time >= scene.seconds) next();
    const start = performance.now();
    frame();
    // On a slow computer, leave most of the time to loading the app.
    due = now + Math.max(frameTime, (performance.now() - start) * 3);
  }
  requestAnimationFrame(step);
}

/** Where the scene is dimmed, so that the logo and the text stay readable. */
function quietAreas({ columns, rows }: Grid, logo: boolean, helping: boolean) {
  const { width, height } = characterSize(innerWidth);
  const spot = (x: number, y: number, wide: number, high: number) => {
    const distance = Math.hypot(x / wide, y / high);
    return 1 - 0.94 * (1 - smooth(0.75, 1.35, distance));
  };
  return Float32Array.from({ length: columns * rows }, (_, i) => {
    const x = ((i % columns) + 0.5 - columns / 2) * width;
    const fromBottom = (rows - 0.5 - Math.floor(i / columns)) * height;
    const text = spot(
      x,
      fromBottom - innerHeight * 0.07 - (helping ? 70 : 20),
      Math.min(helping ? 420 : 260, innerWidth * 0.6),
      helping ? 110 : 46,
    );
    return logo ? text * spot(x, fromBottom - innerHeight / 2, 105, 95) : text;
  });
}

/** Applies the quiet areas, and dissolves the scene while it changes. */
function settle({ light }: Grid, quiet: Float32Array, shown: number) {
  for (let i = 0; i < light.length; i++) {
    light[i] *= quiet[i];
    if (shown < 1.2 && light[i]) {
      const ahead = clamp(shown * 1.2) - noiseAt(i);
      if (ahead <= 0) light[i] = 0;
      // Cells flare up as they come and go.
      else if (ahead < 0.12 && shown < 1) light[i] = clamp(light[i] + 0.35);
    }
  }
}

function addControls(next: () => void) {
  const nav = document.createElement("nav");
  nav.ariaLabel = "Loading screen preview";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Next animation";
  button.onclick = next;
  const link = document.createElement("a");
  link.href = location.pathname;
  link.textContent = "Open Clover";
  nav.append(button, link);
  screen.append(nav);
}

function leave() {
  stopped = true;
  if (!running || still()) return screen.remove();
  screen.classList.add("leaving");
  const fade = screen.animate(
    { opacity: [1, 0] },
    { duration: 260 * look.motion, easing: "ease-out", fill: "forwards" },
  );
  fade.onfinish = fade.oncancel = () => screen.remove();
}

// Whatever the app shows first, even a message, takes the place of this.
new MutationObserver((_, observer) => {
  observer.disconnect();
  leave();
}).observe(root, { childList: true });

if (preview !== undefined) show();
else setTimeout(show, patience);
