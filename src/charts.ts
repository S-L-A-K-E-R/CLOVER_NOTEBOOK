// The charts a program can draw, how they are measured, and how saved ones are
// read back. Drawing them is up to src/ui/Plot.tsx.
import type { Series } from "./model.ts";
import { t } from "./i18n/translate.ts";

export type Values = { name: string; values: number[] };
export type Bars = { name: string; values: (number | null)[] };
export type ChartData =
  | { kind: "lines"; series: Series[] }
  // One value per label for each series. null leaves a gap.
  | { kind: "bars"; labels: string[]; series: Bars[] }
  | { kind: "histogram"; bins?: number; series: Values[] }
  // Row by row. null is a value without a color, such as NaN.
  | {
      kind: "heatmap";
      name: string;
      columns: number;
      values: (number | null)[];
    };
export type Chart = { title?: string; x?: string; y?: string } & ChartData;

export const chartLimits = {
  charts: 16,
  series: 16,
  points: 20_000,
  labels: 200,
  bins: 200,
  cells: 65_536,
  name: 512,
};

export type Range = [from: number, to: number];
export function rangeOf(values: Iterable<number>): Range {
  let from = Infinity,
    to = -Infinity;
  for (const value of values) {
    if (value < from) from = value;
    if (value > to) to = value;
  }
  if (from > to) return [0, 1];
  return from === to ? [from - 1, to + 1] : [from, to];
}

export function ticks([from, to]: Range, count: number) {
  const raw = (to - from) / count,
    unit = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * unit >= raw) ?? 10) * unit;
  const values = [];
  for (let i = 0; i < 60; i++) {
    const n = (Math.ceil(from / step - 0.002) + i) * step;
    if (n > to + step * 0.002) break;
    values.push(n);
  }
  return values;
}

export const pretty = (n: number) => String(Number(n.toPrecision(4)));

export type Bin = { from: number; to: number; counts: number[] };
// Shared bins for every series, so their counts can be compared. Without a
// chosen count, round limits near the square root of the sample size are used.
export function histogram(series: Values[], count?: number): Bin[] {
  const values = series.flatMap((s) => s.values);
  if (!values.length) return [];
  const range = rangeOf(values);
  let edges: number[];
  if (count) {
    const width = (range[1] - range[0]) / count;
    edges = Array.from({ length: count + 1 }, (_, i) => range[0] + i * width);
  } else {
    const longest = Math.max(...series.map((s) => s.values.length));
    const inner = ticks(range, Math.min(40, Math.max(5, Math.sqrt(longest))));
    const step = inner[1] - inner[0];
    edges = [...inner];
    if (edges[0] > range[0]) edges.unshift(edges[0] - step);
    if (edges.at(-1)! < range[1]) edges.push(edges.at(-1)! + step);
  }
  const bins = edges.slice(0, -1).map((from, i) => ({
    from,
    to: edges[i + 1],
    counts: series.map(() => 0),
  }));
  const width = (edges.at(-1)! - edges[0]) / bins.length;
  series.forEach((s, index) => {
    for (const value of s.values) {
      const bin = Math.floor((value - edges[0]) / width);
      bins[Math.max(0, Math.min(bin, bins.length - 1))].counts[index]++;
    }
  });
  return bins;
}

export function describe(chart: Chart) {
  const names =
    chart.kind === "heatmap"
      ? chart.name
      : chart.series.map((s) => s.name).join(", ");
  const kind = {
    lines: t("Line plot of {names}", { names }),
    bars: t("Bar chart of {names}", { names }),
    histogram: t("Histogram of {names}", { names }),
    heatmap: t("Heatmap of {names}", { names }),
  }[chart.kind];
  return `${chart.title ? chart.title + ". " : ""}${kind}`;
}

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.length <= chartLimits.name;
const isList = (value: unknown, limit: number): value is unknown[] =>
  Array.isArray(value) && value.length <= limit;
const isSparse = (value: unknown, limit: number): value is (number | null)[] =>
  isList(value, limit) && value.every((n) => n === null || Number.isFinite(n));
const isNumbers = (value: unknown, limit: number): value is number[] =>
  isList(value, limit) && value.every(Number.isFinite);

export function readSeries(value: unknown): Series[] {
  if (!isList(value, chartLimits.series))
    throw Error(t("Invalid cell output."));
  return value.map((item) => {
    const s = item as Series | null;
    if (
      !s ||
      !isText(s.name) ||
      !isList(s.points, chartLimits.points) ||
      !s.points.every((p) => isNumbers(p, 2) && p.length === 2)
    )
      throw Error(t("Invalid plot data."));
    return { name: s.name, points: s.points };
  });
}

// Saved charts come from files, so keep only fields that are known and valid.
function readChart(value: unknown): Chart {
  const invalid = () => Error(t("Invalid chart data."));
  if (!value || typeof value !== "object") throw invalid();
  const chart = value as Record<string, unknown>;
  const titles: Pick<Chart, "title" | "x" | "y"> = {};
  for (const key of ["title", "x", "y"] as const) {
    const text = chart[key];
    if (text === undefined) continue;
    if (!isText(text)) throw invalid();
    titles[key] = text;
  }
  const named = <T>(valid: (values: unknown) => values is T) => {
    if (!isList(chart.series, chartLimits.series)) throw invalid();
    return chart.series.map((item) => {
      const s = item as { name?: unknown; values?: unknown } | null;
      if (!s || !isText(s.name) || !valid(s.values)) throw invalid();
      return { name: s.name, values: s.values };
    });
  };
  switch (chart.kind) {
    case "lines":
      return { ...titles, kind: "lines", series: readSeries(chart.series) };
    case "bars": {
      const { labels } = chart;
      if (!isList(labels, chartLimits.labels) || !labels.every(isText))
        throw invalid();
      const series = named(
        (values): values is (number | null)[] =>
          isSparse(values, chartLimits.labels) &&
          values.length === labels.length,
      );
      return { ...titles, kind: "bars", labels, series };
    }
    case "histogram": {
      const bins = chart.bins as number | undefined;
      if (
        bins !== undefined &&
        !(Number.isInteger(bins) && bins > 0 && bins <= chartLimits.bins)
      )
        throw invalid();
      const series = named((values) => isNumbers(values, chartLimits.points));
      return { ...titles, kind: "histogram", bins, series };
    }
    case "heatmap": {
      const { name, values } = chart;
      const columns = chart.columns as number;
      if (
        !isText(name) ||
        !isSparse(values, chartLimits.cells) ||
        !Number.isInteger(columns) ||
        columns < 1 ||
        !values.length ||
        values.length % columns
      )
        throw invalid();
      return { ...titles, kind: "heatmap", name, columns, values };
    }
  }
  throw invalid();
}
export function readCharts(value: unknown): Chart[] {
  if (!isList(value, chartLimits.charts)) throw Error(t("Invalid chart data."));
  return value.map(readChart);
}
