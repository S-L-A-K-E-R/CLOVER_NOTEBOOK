// Draws a chart on a canvas and tells what is under the pointer. It works in
// design pixels. The caller scales the canvas for the screen or for a file.
import {
  histogram,
  pretty,
  rangeOf,
  ticks,
  type Bin,
  type Chart,
  type Range,
} from "../charts.ts";
import { mix } from "../theme.ts";
import type { Palette } from "../themes.ts";
import { t } from "../i18n/translate.ts";

export const seriesColors = [
  "#5bdeb0",
  "#ab94ff",
  "#f9af68",
  "#66bdfa",
  "#f57fa2",
  "#e6d764",
  "#6cdfeb",
  "#fd886d",
];
export const seriesColor = (index: number) =>
  seriesColors[index % seriesColors.length];

export type View = {
  chart: Chart;
  // Visible series, by their position in the chart, so colors never move.
  active: number[];
  x: Range;
  y: Range;
  bins: Bin[];
};
// Keeps the longest bar away from the edge of the chart.
const headroom = 1.06;
export function measure(chart: Chart, hidden: string[]): View {
  if (chart.kind === "heatmap") {
    const rows = chart.values.length / chart.columns;
    return { chart, active: [], x: [0, chart.columns], y: [0, rows], bins: [] };
  }
  const active = chart.series.flatMap((s, i) =>
    hidden.includes(s.name) ? [] : [i],
  );
  if (chart.kind === "lines") {
    const points = active.flatMap((i) => chart.series[i].points);
    return {
      chart,
      active: active.filter((i) => chart.series[i].points.length),
      x: rangeOf(points.map((p) => p[0])),
      y: rangeOf(points.map((p) => p[1])),
      bins: [],
    };
  }
  if (chart.kind === "bars") {
    const values = active.flatMap((i) => chart.series[i].values);
    const heights = values.filter((n) => n !== null);
    // Bars compare lengths, so they always start at zero.
    const y = rangeOf([0, ...heights]);
    if (heights.every((n) => n === 0)) y[0] = 0;
    return {
      chart,
      active,
      x: [0, chart.labels.length],
      y: [y[0] * headroom, y[1] * headroom],
      bins: [],
    };
  }
  const bins = histogram(
    active.map((i) => chart.series[i]),
    chart.bins,
  );
  return {
    chart,
    active,
    x: bins.length ? [bins[0].from, bins.at(-1)!.to] : [0, 1],
    y: [0, Math.max(1, ...bins.flatMap((bin) => bin.counts)) * headroom],
    bins,
  };
}

export type Size = { width: number; height: number };
type Point = { x: number; y: number };
function frame({ chart, x, y }: View, { width, height }: Size) {
  const left = 44 + (chart.y ? 20 : 0),
    right = width - (chart.kind === "heatmap" ? 66 : 22),
    top = 14 + (chart.title ? 22 : 0),
    bottom = height - 29 - (chart.x ? 18 : 0);
  // The first row of a heatmap is at the top, like a table.
  const down = chart.kind === "heatmap" ? y : ([y[1], y[0]] as const);
  return {
    left,
    right,
    top,
    bottom,
    toX: (n: number) => left + ((n - x[0]) / (x[1] - x[0])) * (right - left),
    toY: (n: number) =>
      top + ((n - down[0]) / (down[1] - down[0])) * (bottom - top),
    fromX: (n: number) => x[0] + ((n - left) / (right - left)) * (x[1] - x[0]),
    fromY: (n: number) =>
      down[0] + ((n - top) / (bottom - top)) * (down[1] - down[0]),
  };
}
type Frame = ReturnType<typeof frame>;

// Negative values get a second color, with the background at zero.
function heatScale(values: (number | null)[], colors: Palette) {
  const [low, high] = rangeOf(values.filter((n) => n !== null));
  const strong = colors.accent;
  if (low < 0 && high > 0) {
    const limit = Math.max(-low, high);
    return {
      range: [-limit, limit] as Range,
      color: (n: number) =>
        mix(colors.edge, n < 0 ? "#fd886d" : strong, Math.abs(n) / limit),
    };
  }
  return {
    range: [low, high] as Range,
    color: (n: number) => mix(colors.edge, strong, (n - low) / (high - low)),
  };
}

export type Reading = {
  title: string;
  rows: { name: string; value: string }[];
  marks: { series: number; x: number; y: number }[];
  // The highlighted label, bin or heatmap cell
  slot?: number;
};
const short = (n: number) => String(Number(n.toPrecision(3)));
const shown = (value: number | null) =>
  value === null ? t("no value") : pretty(value);
export function readAt(
  view: View,
  size: Size,
  pointer: Point,
): Reading | undefined {
  const { chart, active, bins } = view;
  const at = frame(view, size);
  if (
    pointer.x < at.left ||
    pointer.x > at.right ||
    pointer.y < 0 ||
    pointer.y > size.height
  )
    return;
  const x = at.fromX(pointer.x);
  if (chart.kind === "heatmap") {
    const rows = chart.values.length / chart.columns;
    const column = Math.min(chart.columns - 1, Math.floor(x)),
      row = Math.max(0, Math.min(rows - 1, Math.floor(at.fromY(pointer.y))));
    const slot = row * chart.columns + column;
    const value = chart.values[slot];
    return {
      title: t("row {row}, column {column}", { row, column }),
      rows: [{ name: chart.name, value: shown(value) }],
      marks: [],
      slot,
    };
  }
  if (!active.length) return;
  if (chart.kind === "lines") {
    const marks = active.map((series) => {
      const [nearestX, y] = chart.series[series].points.reduce((a, b) =>
        Math.abs(a[0] - x) < Math.abs(b[0] - x) ? a : b,
      );
      return { series, x: nearestX, y };
    });
    return {
      title: "x = " + pretty(marks[0].x),
      rows: marks.map(({ series, y }) => ({
        name: chart.series[series].name,
        value: pretty(y),
      })),
      marks,
    };
  }
  if (chart.kind === "bars") {
    const slot = Math.min(chart.labels.length - 1, Math.floor(x));
    return {
      title: chart.labels[slot],
      rows: active.map((series) => {
        const { name, values } = chart.series[series];
        return { name, value: shown(values[slot]) };
      }),
      marks: [],
      slot,
    };
  }
  if (!bins.length) return;
  const width = bins[0].to - bins[0].from;
  const slot = Math.max(
    0,
    Math.min(bins.length - 1, Math.floor((x - bins[0].from) / width)),
  );
  return {
    title: t("{value} to {value2}", {
      value: pretty(bins[slot].from),
      value2: pretty(bins[slot].to),
    }),
    rows: active.map((series, i) => ({
      name: chart.series[series].name,
      value: String(bins[slot].counts[i]),
    })),
    marks: [],
    slot,
  };
}

function axes(
  c: CanvasRenderingContext2D,
  view: View,
  size: Size,
  at: Frame,
  colors: Palette,
) {
  const { chart } = view;
  const { width, height } = size;
  c.textAlign = "center";
  const xLabel = (text: string, x: number, room: number) => {
    c.fillStyle = colors.muted;
    c.fillText(text, x, at.bottom + 19, room);
  };
  if (chart.kind === "bars") {
    const room = (at.right - at.left) / chart.labels.length;
    // Leave labels out rather than squeezing them until nobody can read them.
    const step = Math.ceil(26 / room);
    chart.labels.forEach((label, i) => {
      if (i % step === 0)
        xLabel(label, at.toX(i + 0.5), Math.max(12, room * step - 6));
    });
  } else {
    const count = Math.max(2, Math.min(10, Math.floor(width / 82)));
    const whole = chart.kind === "heatmap";
    for (const n of ticks(view.x, count)) {
      if (whole && (!Number.isInteger(n) || n >= view.x[1])) continue;
      const x = Math.round(at.toX(whole ? n + 0.5 : n)) + 0.5;
      if (!whole) {
        c.strokeStyle = colors.edge;
        c.beginPath();
        c.moveTo(x, at.top);
        c.lineTo(x, at.bottom);
        c.stroke();
      }
      xLabel(pretty(n), x, 52);
    }
  }
  c.textAlign = "right";
  for (const n of ticks(view.y, Math.max(4, Math.floor(height / 42)))) {
    const heat = chart.kind === "heatmap";
    if ((heat || chart.kind === "histogram") && !Number.isInteger(n)) continue;
    if (heat && n >= view.y[1]) continue;
    const y = Math.round(at.toY(heat ? n + 0.5 : n)) + 0.5;
    if (!heat) {
      c.strokeStyle =
        n === 0 ? mix(colors.line, colors.muted, 0.3) : colors.edge;
      c.beginPath();
      c.moveTo(at.left, y);
      c.lineTo(at.right, y);
      c.stroke();
    }
    c.fillStyle = colors.muted;
    c.fillText(pretty(n), at.left - 11, y, 32);
  }
}

function titles(
  c: CanvasRenderingContext2D,
  { chart }: View,
  { height }: Size,
  at: Frame,
  colors: Palette,
) {
  const middle = (at.left + at.right) / 2,
    room = at.right - at.left;
  c.textAlign = "center";
  if (chart.title) {
    c.save();
    c.font = "600 13px Inter, sans-serif";
    c.fillStyle = colors.fg;
    c.fillText(chart.title, middle, 14, room);
    c.restore();
  }
  c.fillStyle = colors.soft;
  if (chart.x) c.fillText(chart.x, middle, height - 9, room);
  if (chart.y) {
    c.save();
    c.translate(10, (at.top + at.bottom) / 2);
    c.rotate(-Math.PI / 2);
    c.fillText(chart.y, 0, 0, at.bottom - at.top);
    c.restore();
  }
}

// One group of bars per label or bin, with a small gap between neighbors.
function columns(
  c: CanvasRenderingContext2D,
  at: Frame,
  active: number[],
  from: number,
  to: number,
  heights: (number | null)[],
) {
  const width = (to - from) / active.length,
    gap = width > 6 ? 2 : width > 3 ? 1 : 0,
    zero = at.toY(0);
  heights.forEach((height, i) => {
    if (!height) return;
    const x = from + i * width + gap / 2,
      end = at.toY(height),
      radius = Math.min(4, (width - gap) / 2, Math.abs(end - zero));
    c.fillStyle = seriesColor(active[i]);
    c.beginPath();
    c.roundRect(
      x,
      Math.min(end, zero),
      Math.max(0.5, width - gap),
      Math.abs(end - zero),
      height > 0 ? [radius, radius, 0, 0] : [0, 0, radius, radius],
    );
    c.fill();
  });
}

function heatmap(
  c: CanvasRenderingContext2D,
  chart: Extract<Chart, { kind: "heatmap" }>,
  at: Frame,
  slot: number | undefined,
  colors: Palette,
) {
  const { range, color } = heatScale(chart.values, colors);
  const width = (at.right - at.left) / chart.columns,
    height = ((at.bottom - at.top) * chart.columns) / chart.values.length;
  const gap = Math.min(width, height) > 12 ? 1 : 0;
  const place = (i: number) =>
    [
      at.left + (i % chart.columns) * width,
      at.top + Math.floor(i / chart.columns) * height,
    ] as const;
  chart.values.forEach((value, i) => {
    if (value === null) return;
    const [x, y] = place(i);
    c.fillStyle = color(value);
    // Small cells overlap slightly, or thin lines would show between them.
    c.fillRect(
      x,
      y,
      width - gap + (gap ? 0 : 0.6),
      height - gap + (gap ? 0 : 0.6),
    );
  });
  if (slot !== undefined) {
    c.strokeStyle = colors.fg;
    c.lineWidth = 1.5;
    c.strokeRect(...place(slot), width - gap, height - gap);
  }
  const scale = c.createLinearGradient(0, at.bottom, 0, at.top);
  for (let i = 0; i <= 8; i++)
    scale.addColorStop(
      i / 8,
      color(range[0] + (i / 8) * (range[1] - range[0])),
    );
  c.fillStyle = scale;
  c.fillRect(at.right + 12, at.top, 8, at.bottom - at.top);
  c.fillStyle = colors.muted;
  c.textAlign = "left";
  c.fillText(short(range[1]), at.right + 25, at.top + 5, 38);
  c.fillText(short(range[0]), at.right + 25, at.bottom - 5, 38);
}

export function paint(
  c: CanvasRenderingContext2D,
  view: View,
  size: Size,
  colors: Palette,
  pointer?: Point,
) {
  const { chart, active, bins } = view;
  const at = frame(view, size);
  const reading = pointer && readAt(view, size, pointer);
  c.font = '11px "JetBrains Mono", monospace';
  c.textBaseline = "middle";
  titles(c, view, size, at, colors);
  if (!active.length && chart.kind !== "heatmap") return;
  axes(c, view, size, at, colors);
  if (chart.kind === "heatmap")
    return heatmap(c, chart, at, reading?.slot, colors);
  if (chart.kind === "bars" || chart.kind === "histogram") {
    const slots = chart.kind === "bars" ? chart.labels.length : bins.length;
    for (let i = 0; i < slots; i++) {
      const bin = bins[i] as Bin | undefined;
      const from = at.toX(bin ? bin.from : i),
        to = at.toX(bin ? bin.to : i + 1);
      if (i === reading?.slot) {
        c.fillStyle = colors.pick;
        c.fillRect(from, at.top, to - from, at.bottom - at.top);
      }
      // Labels are separate things, bins touch each other.
      const margin = bin ? 0 : (to - from) * 0.14;
      columns(
        c,
        at,
        active,
        from + margin,
        to - margin,
        bin?.counts ??
          active.map((s) =>
            chart.kind === "bars" ? chart.series[s].values[i] : null,
          ),
      );
    }
    return;
  }
  if (reading) {
    c.strokeStyle = colors.muted;
    c.setLineDash([3, 3]);
    c.beginPath();
    c.moveTo(pointer.x, at.top);
    c.lineTo(pointer.x, at.bottom);
    c.stroke();
    c.setLineDash([]);
  }
  for (const index of active) {
    const { points } = chart.series[index];
    const color = seriesColor(index);
    c.beginPath();
    c.lineWidth = 2.35;
    c.lineJoin = "round";
    c.lineCap = "round";
    for (const [x, y] of points) c.lineTo(at.toX(x), at.toY(y));
    c.strokeStyle = color;
    c.stroke();
    const mark =
      reading?.marks.find((m) => m.series === index) ??
      (points.length === 1 ? { x: points[0][0], y: points[0][1] } : undefined);
    if (mark) {
      c.beginPath();
      c.arc(at.toX(mark.x), at.toY(mark.y), 4, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = colors.cell;
      c.stroke();
    }
  }
}
