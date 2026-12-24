import { useContext, useLayoutEffect, useRef } from "react";
import { createGrid, type Grid } from "../loading/grid";
import { clamp, randomFrom } from "../loading/math";
import { createPainter } from "../loading/painter";
import { pictureStart, soften } from "../terminalLife/room";
import { lifeSceneIds, lifeScenes } from "../terminalLife/scenes";
import { viewOf } from "./childWindow";
import { motionTime, reducedMotion } from "./motion";
import { interfaceScale } from "./scale";
import { ThemePalette } from "./useTheme";
import "./terminalLife.css";

// Slow scenes do not need more, and it leaves the computer alone.
const frameTime = 1000 / 15;
const cellWidth = 6.5;
const proportion = 1.9;
// Seconds a scene takes to appear and to dissolve.
const changing = 3;

type Props = {
  /** The length of the longest line, in characters. 0 while it is empty. */
  longest: number;
  /** Whether the text shares its place with something that needs more room. */
  hidden: boolean;
  /** The size of the text, to follow a change in Settings. */
  font: number;
  /** Of a character, for a font size of 1. */
  characterWidth: number;
};

/** Small plants and lights in the empty terminal, drawn with characters. */
export function TerminalLife({ longest, hidden, font, characterWidth }: Props) {
  const { side: bg, fg, accent } = useContext(ThemePalette);
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const glow = useRef<HTMLCanvasElement>(null);
  // Kept here, so that a new size or theme continues where the picture was.
  const moment = useRef({
    turn: Math.floor(Math.random() * lifeSceneIds.length),
    seed: Math.floor(Math.random() * 2 ** 32),
    time: 0,
    start: undefined as number | undefined,
  });
  const text = useRef({ longest, hidden, characterWidth });
  const place = useRef(() => {});

  useLayoutEffect(() => {
    const node = area.current!;
    const view = viewOf(node);
    let grid: Grid | undefined;
    let draw: (time: number) => void;
    let show: (grid: Grid) => void;
    let goal = 0;
    let timer = 0;
    let request = 0;
    let last = 0;
    const still = () => !motionTime(1) || reducedMotion.matches;
    const scene = () => lifeScenes[lifeSceneIds[moment.current.turn]];

    function open() {
      const { turn, seed } = moment.current;
      draw = scene().create(grid!, randomFrom(seed));
      node.dataset.scene = lifeSceneIds[turn];
    }
    function paint() {
      if (!grid) return;
      const { time, start } = moment.current;
      const { seconds, still: best } = scene();
      grid.clear();
      if (still()) {
        draw(best);
        soften(grid, goal, 1);
      } else {
        draw(time);
        soften(grid, start!, Math.min(1, (seconds - time) / changing));
      }
      show(grid);
    }
    // Rests completely when there is nothing to see or to move.
    function wake() {
      if (timer || request || !grid || still()) return;
      last = view.performance.now();
      wait();
    }
    function wait() {
      timer = view.setTimeout(() => {
        timer = 0;
        request = view.requestAnimationFrame(step);
      }, frameTime);
    }
    function step(now: number) {
      request = 0;
      if (!grid) return;
      const current = moment.current;
      // After a pause, such as a hidden tab, continue where it was.
      const passed = clamp((now - last) / 1000, 0, 0.15);
      last = now;
      if (still()) return paint();
      current.time += passed / motionTime(1);
      if (current.time >= scene().seconds) {
        current.turn = (current.turn + 1) % lifeSceneIds.length;
        current.seed++;
        current.time = 0;
        open();
      }
      // Makes way for text at once, and comes back slowly.
      const start = current.start!;
      current.start =
        Math.abs(goal - start) < 0.5
          ? goal
          : start +
            (goal - start) * (1 - Math.exp(-passed * (goal > start ? 9 : 1)));
      paint();
      if (goal < grid.columns || current.start !== goal) wait();
    }

    place.current = () => {
      if (!grid) return;
      const { longest, hidden, characterWidth } = text.current;
      const { fontSize, paddingLeft } = view.getComputedStyle(node);
      // Below the output are buttons and the input line, which need this much.
      const letters = longest * parseFloat(fontSize) * characterWidth;
      const right =
        parseFloat(paddingLeft) + Math.max(letters, 500 * interfaceScale(node));
      const width = canvas.current!.getBoundingClientRect().width;
      goal = hidden
        ? grid.columns
        : pictureStart(
            grid.columns,
            longest && width ? (right / width) * grid.columns : 0,
          );
      node.dataset.place =
        goal === 0 ? "all" : goal < grid.columns ? "side" : "none";
      moment.current.start ??= goal;
      if (still()) paint();
      else wake();
    };
    function resize() {
      const scale = Math.min(view.devicePixelRatio || 1, 2);
      const wide = cellWidth * interfaceScale(node);
      // Whole pixels keep the characters sharp.
      const size = {
        width: Math.max(1, Math.round(wide * scale)) / scale,
        height: Math.max(1, Math.round(wide * proportion * scale)) / scale,
      };
      const before = grid?.columns;
      const columns = Math.floor(node.clientWidth / size.width);
      const rows = Math.floor(node.clientHeight / size.height);
      if (columns < 1 || rows < 1) {
        grid = undefined;
        return;
      }
      grid = createGrid(columns, rows, size.height / size.width);
      show = createPainter(
        canvas.current!,
        glow.current!,
        grid,
        { bg, fg, accent, motion: 1 },
        scale,
        size,
      );
      if (before && moment.current.start)
        moment.current.start += columns - before;
      open();
      place.current();
      paint();
    }

    const observer = new view.ResizeObserver(resize);
    observer.observe(node);
    const motionChanged = () => {
      paint();
      wake();
    };
    reducedMotion.addEventListener("change", motionChanged);
    return () => {
      view.clearTimeout(timer);
      view.cancelAnimationFrame(request);
      observer.disconnect();
      reducedMotion.removeEventListener("change", motionChanged);
      grid = undefined;
      place.current = () => {};
    };
  }, [bg, fg, accent]);

  useLayoutEffect(() => {
    text.current = { longest, hidden, characterWidth };
    place.current();
  }, [longest, hidden, font, characterWidth]);

  return (
    <div className="terminal-life" ref={area} aria-hidden="true">
      <canvas ref={canvas} />
      <canvas ref={glow} />
    </div>
  );
}
