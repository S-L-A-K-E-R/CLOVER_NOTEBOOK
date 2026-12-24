// Collects the data of plot.h calls until a cell or the program ends.
import {
  chartLimits,
  type Bars,
  type Chart,
  type ChartData,
  type Values,
} from "../charts.ts";
import type { Series } from "../model.ts";
import { t } from "../i18n/translate.ts";

type Kind = ChartData["kind"];
type Titles = Pick<Chart, "title" | "x" | "y">;

export function chartRecorder() {
  // Points outside any chart keep their own list, as in older notebooks.
  let series: Series[] = [];
  let charts: Chart[] = [];
  let current: Chart | undefined;
  // A chart gets its kind from its first data.
  let started: Titles | undefined;
  let requestedBins: number | undefined;
  let points = 0,
    cells = 0;

  function count() {
    if (++points > chartLimits.points)
      throw Error(t("Plot limit reached (20,000 points per run)."));
  }
  function named<T extends { name: string }>(list: T[], name: string, make: T) {
    const found = list.find((s) => s.name === name);
    if (found) return found;
    if (list.length >= chartLimits.series)
      throw Error(t("A plot can contain up to 16 series."));
    list.push(make);
    return make;
  }
  function add(data: ChartData) {
    if (charts.length >= chartLimits.charts)
      throw Error(t("A cell or program can show up to 16 charts."));
    current = { ...started, ...data };
    started = undefined;
    charts.push(current);
    return current;
  }
  function chart<K extends Kind>(
    kind: K,
    empty: () => Extract<ChartData, { kind: K }>,
  ) {
    if (started || current?.kind !== kind) add(empty());
    return current as Extract<Chart, { kind: K }>;
  }

  return {
    start(titles: Titles) {
      started = titles;
      current = undefined;
      requestedBins = undefined;
    },
    point(name: string, x: number, y: number) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      count();
      const lines =
        started || current?.kind === "lines"
          ? chart("lines", () => ({ kind: "lines", series: [] })).series
          : series;
      named(lines, name, { name, points: [] }).points.push([x, y]);
    },
    bar(name: string, label: string, value: number) {
      if (!Number.isFinite(value)) return;
      count();
      const { labels, series } = chart("bars", () => ({
        kind: "bars",
        labels: [],
        series: [],
      }));
      const bars = named<Bars>(series, name, {
        name,
        values: labels.map(() => null),
      });
      let index = labels.indexOf(label);
      if (index < 0) {
        if (labels.length >= chartLimits.labels)
          throw Error(t("A bar chart can contain up to 200 labels."));
        index = labels.push(label) - 1;
        for (const s of series) s.values.push(null);
      }
      bars.values[index] = value;
    },
    sample(name: string, value: number) {
      if (!Number.isFinite(value)) return;
      count();
      const { series } = chart("histogram", () => ({
        kind: "histogram",
        bins: requestedBins,
        series: [],
      }));
      named<Values>(series, name, { name, values: [] }).values.push(value);
    },
    bins(count: number) {
      if (count < 0 || count > chartLimits.bins)
        throw Error(t("Choose 1 to 200 histogram bins, or 0 for automatic."));
      requestedBins = count || undefined;
      if (current?.kind === "histogram") current.bins = requestedBins;
    },
    heatmap(name: string, values: number[], columns: number) {
      if ((cells += values.length) > chartLimits.cells)
        throw Error(t("Heatmap limit reached (65,536 values per run)."));
      add({
        kind: "heatmap",
        name,
        columns,
        // Six digits are more than colors can show, and keep notebooks small.
        values: values.map((n) =>
          Number.isFinite(n) ? Number(n.toPrecision(6)) : null,
        ),
      });
    },
    // What was drawn since the last call
    take() {
      const taken = { series, charts };
      series = [];
      charts = [];
      current = started = requestedBins = undefined;
      return taken;
    },
  };
}
