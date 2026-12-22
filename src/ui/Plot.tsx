import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download, Expand, RotateCcw } from "lucide-react";
import type { Series } from "../model";
import { download, IconButton, Modal } from "./common";
import { interfaceScale, rem } from "./scale";
const palette = [
  "#5bdeb0",
  "#ab94ff",
  "#f9af68",
  "#66bdfa",
  "#f57fa2",
  "#e6d764",
  "#6cdfeb",
  "#fd886d",
];
const pretty = (n: number) => String(Number(n.toPrecision(4)));
function ticks(min: number, max: number, count: number) {
  const raw = (max - min) / count,
    unit = 10 ** Math.floor(Math.log10(raw));
  const inc = ([1, 2, 2.5, 5, 10].find((n) => n * unit >= raw) ?? 10) * unit;
  const values = [];
  for (let i = 0; i < 60; i++) {
    const n = (Math.ceil(min / inc - 0.002) + i) * inc;
    if (n > max + inc * 0.002) break;
    values.push(n);
  }
  return values;
}
export function Plot({
  series,
  large = false,
}: {
  series: Series[];
  large?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tooltip, hover] = useState<number | null>(null),
    [expanded, expand] = useState(false),
    [hidden, hide] = useState<string[]>([]);
  const [size, resize] = useState([800, 210, 1]);
  const active = useMemo(
    () => series.filter((s) => !hidden.includes(s.name) && s.points.length),
    [series, hidden],
  );
  // Draw at the design size, then enlarge everything by the interface scale.
  const [w, h, ui] = size,
    L = 44,
    R = 22,
    T = 14,
    B = 29;
  const { x1, x2, y1, y2 } = useMemo(() => {
    let x1 = Infinity,
      x2 = -Infinity,
      y1 = Infinity,
      y2 = -Infinity;
    for (const s of active)
      for (const [x, y] of s.points) {
        x1 = Math.min(x, x1);
        x2 = Math.max(x, x2);
        y1 = Math.min(y, y1);
        y2 = Math.max(y, y2);
      }
    if (x1 === x2) {
      x1--;
      x2++;
    }
    if (y1 === y2) {
      y1--;
      y2++;
    }
    return { x1, x2, y1, y2 };
  }, [active]);
  const xPos = (x: number) => L + ((x - x1) / (x2 - x1)) * (w - L - R);
  const yPos = (y: number) => T + ((y2 - y) / (y2 - y1)) * (h - T - B);
  const dataX = x1 + (((tooltip ?? 0) - L) / (w - L - R)) * (x2 - x1);
  const at = active.map((s) =>
    s.points.reduce((a, b) =>
      Math.abs(a[0] - dataX) < Math.abs(b[0] - dataX) ? a : b,
    ),
  );
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => {
      const ui = interfaceScale();
      resize([e.contentRect.width / ui, e.contentRect.height / ui, ui]);
    });
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  function draw(
    canvas: HTMLCanvasElement,
    pointer: number | null,
    scale: number,
  ) {
    canvas.width = w * scale;
    canvas.height = h * scale;
    const c = canvas.getContext("2d")!;
    c.scale(scale, scale);
    const light = document.documentElement.dataset.theme === "light";
    const grid = light ? "#e1e6eb" : "#30343e",
      muted = light ? "#667380" : "#939ba9";
    c.font = '11px "JetBrains Mono", monospace';
    c.textAlign = "center";
    c.textBaseline = "middle";
    if (!active.length) return;
    for (const x of ticks(
      x1,
      x2,
      Math.max(2, Math.min(10, Math.floor(w / 82))),
    )) {
      const p = Math.round(xPos(x)) + 0.5;
      c.strokeStyle = grid;
      c.beginPath();
      c.moveTo(p, T);
      c.lineTo(p, h - B);
      c.stroke();
      c.fillStyle = muted;
      c.fillText(pretty(x), p, h - 10, 52);
    }
    c.textAlign = "right";
    for (const y of ticks(y1, y2, Math.max(4, Math.floor(h / 42)))) {
      const p = Math.round(yPos(y)) + 0.5;
      c.strokeStyle = y === 0 ? (light ? "#a4aeb9" : "#454953") : grid;
      c.beginPath();
      c.moveTo(L, p);
      c.lineTo(w - R, p);
      c.stroke();
      c.fillStyle = muted;
      c.fillText(pretty(y), L - 11, p, 32);
    }
    if (pointer !== null) {
      c.strokeStyle = muted;
      c.setLineDash([3, 3]);
      c.beginPath();
      c.moveTo(pointer, T);
      c.lineTo(pointer, h - B);
      c.stroke();
      c.setLineDash([]);
    }
    active.forEach((s, i) => {
      const color = palette[series.indexOf(s) % palette.length];
      c.beginPath();
      c.lineWidth = 2.35;
      c.lineJoin = "round";
      c.lineCap = "round";
      for (const [x, y] of s.points) c.lineTo(xPos(x), yPos(y));
      c.strokeStyle = color;
      c.stroke();
      if (pointer !== null || s.points.length === 1) {
        const [x, y] = at[i];
        c.beginPath();
        c.arc(xPos(x), yPos(y), 4, 0, Math.PI * 2);
        c.fillStyle = color;
        c.fill();
        c.strokeStyle = light ? "#fff" : "#171920";
        c.stroke();
      }
    });
  }
  useLayoutEffect(() => {
    draw(ref.current!, tooltip, (window.devicePixelRatio || 1) * ui);
  });
  function save() {
    const canvas = document.createElement("canvas");
    draw(canvas, null, 2);
    const c = canvas.getContext("2d")!;
    c.globalCompositeOperation = "destination-over";
    c.fillStyle =
      document.documentElement.dataset.theme === "light"
        ? "#ffffff"
        : "#191b21";
    c.fillRect(0, 0, w, h);
    canvas.toBlob((b) => {
      if (b) download("plot.png", b);
    });
  }
  return (
    <div className={"plot " + (large ? "big" : "")}>
      <div className="plot-header">
        <div className="legend">
          {series.map((s, i) => (
            <button
              key={i}
              className={hidden.includes(s.name) ? "off" : ""}
              title={"Toggle " + s.name}
              onClick={() =>
                hide(
                  hidden.includes(s.name)
                    ? hidden.filter((x) => x !== s.name)
                    : [...hidden, s.name],
                )
              }
            >
              <i style={{ background: palette[i % palette.length] }} />
              {s.name}
            </button>
          ))}
          {hidden.length > 0 && (
            <IconButton
              label="Reset series"
              textLabel="Reset"
              onClick={() => hide([])}
            >
              <RotateCcw />
            </IconButton>
          )}
        </div>
        <IconButton label="Download plot as PNG" textLabel="PNG" onClick={save}>
          <Download />
        </IconButton>
        {!large && (
          <IconButton
            label="Expand plot"
            textLabel="Expand"
            onClick={() => expand(true)}
          >
            <Expand />
          </IconButton>
        )}
      </div>
      <canvas
        aria-label={"Line plot of " + series.map((s) => s.name).join(", ")}
        role="img"
        ref={ref}
        onPointerMove={(e) => {
          const { left } = e.currentTarget.getBoundingClientRect();
          const x = (e.clientX - left) / ui;
          hover(x >= L && x <= w - R ? x : null);
        }}
        onPointerLeave={() => hover(null)}
      />
      {tooltip !== null && at.length > 0 && (
        <div
          className="probe"
          style={
            tooltip > w / 2
              ? { right: rem(w - tooltip + 14) }
              : { left: rem(tooltip + 14) }
          }
        >
          x = {pretty(at[0][0])}
          {active.map((s, i) => (
            <div key={i}>
              {s.name} &nbsp; {pretty(at[i][1])}
            </div>
          ))}
        </div>
      )}
      {expanded && (
        <Modal wide close={() => expand(false)} title="Plot">
          <Plot series={series} large />
        </Modal>
      )}
    </div>
  );
}
