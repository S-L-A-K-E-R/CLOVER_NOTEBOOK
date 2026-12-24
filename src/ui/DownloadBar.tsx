import { useContext, useLayoutEffect, useRef, useState } from "react";
import { createPicker, designs } from "../downloads/designs";
import { createGrid } from "../loading/grid";
import { randomFrom } from "../loading/math";
import { createPainter } from "../loading/painter";
import "./downloadBar.css";
import { motionAllowed, motionTime } from "./motion";
import { interfaceScale } from "./scale";
import { ThemePalette } from "./useTheme";
import { t } from "../i18n/translate";

// In step with downloadBar.css.
const pictureHeight = 88;
const proportion = 1.9;
const frameTime = 1000 / 30;
// The moment shown to people who avoid motion.
const still = 2.2;

const pickDesign = createPicker(Math.random);

/** How many files have arrived, with a small ASCII picture that fills up. */
export function DownloadBar({ done, total }: { done: number; total: number }) {
  const palette = useContext(ThemePalette);
  const [design] = useState(pickDesign);
  const [seed] = useState(() => Math.random() * 2 ** 32);
  const picture = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const glow = useRef<HTMLCanvasElement>(null);
  const progress = total ? done / total : 0;
  const goal = useRef(progress);
  goal.current = progress;
  // Kept here, so that a new size or theme continues where the picture was.
  const moment = useRef({ time: 0, progress });
  const { side: bg, fg, accent } = palette;

  useLayoutEffect(() => {
    let paint = () => {};
    function resize() {
      const zoom = interfaceScale();
      const scale = Math.min(devicePixelRatio || 1, 2);
      const { rows, create } = designs[design];
      const height = (pictureHeight / rows) * zoom;
      // Whole pixels keep the characters sharp.
      const size = {
        width: Math.round((height / proportion) * scale) / scale,
        height: Math.floor(height * scale) / scale,
      };
      const columns = Math.floor(picture.current!.clientWidth / size.width);
      if (columns < 1) return;
      const grid = createGrid(columns, rows, size.height / size.width);
      const draw = create(grid, randomFrom(seed));
      const show = createPainter(
        canvas.current!,
        glow.current!,
        grid,
        { bg, fg, accent, motion: 1 },
        scale,
        size,
      );
      paint = () => {
        grid.clear();
        draw(moment.current.time, moment.current.progress);
        show(grid);
      };
      paint();
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(picture.current!);

    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      frame = requestAnimationFrame(step);
      if (now - last < frameTime - 2) return;
      // After a pause, such as a hidden tab, continue where it was.
      const passed = Math.min(0.1, (now - last) / 1000);
      last = now;
      const current = moment.current;
      if (motionAllowed()) {
        current.time += passed / motionTime(1);
        // Files arrive in bursts. The picture catches up smoothly.
        current.progress +=
          (goal.current - current.progress) * (1 - Math.exp(-passed * 7));
      } else {
        if (current.time === still && current.progress === goal.current) return;
        current.time = still;
        current.progress = goal.current;
      }
      paint();
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [design, seed, bg, fg, accent]);

  return (
    <div
      className="download-bar"
      role="progressbar"
      aria-label={t("Files downloaded")}
      aria-valuemin={0}
      aria-valuemax={total || undefined}
      aria-valuenow={total ? done : undefined}
      aria-valuetext={total ? `${done} of ${total} files` : undefined}
      data-design={design}
    >
      <div className="download-picture" ref={picture} aria-hidden="true">
        <canvas ref={canvas} />
        <canvas ref={glow} />
      </div>
      <div className="download-count" aria-hidden="true">
        <span>{total ? `[${done}/${total}]` : "[…]"}</span>
        <span className="download-track">
          <span style={{ width: progress * 100 + "%" }} />
        </span>
      </div>
    </div>
  );
}
