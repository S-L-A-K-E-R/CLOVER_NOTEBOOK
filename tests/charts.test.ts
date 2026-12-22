import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chartLimits,
  histogram,
  rangeOf,
  readCharts,
  ticks,
  type Chart,
} from "../src/charts.ts";
import { chartRecorder } from "../src/runtime/chartRecorder.ts";
import { measure } from "../src/ui/paintChart.ts";

test("ranges and ticks cover empty, equal and negative values", () => {
  assert.deepEqual(rangeOf([]), [0, 1]);
  assert.deepEqual(rangeOf([5, 5]), [4, 6]);
  assert.deepEqual(rangeOf([3, -2, 1]), [-2, 3]);
  assert.deepEqual(ticks([0, 10], 5), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(ticks([-1, 1], 4), [-1, -0.5, 0, 0.5, 1]);
});

test("a histogram counts every sample once, with shared bins", () => {
  const series = [
    { name: "a", values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    { name: "b", values: [10, 10, 10] },
  ];
  for (const count of [undefined, 1, 4, 200]) {
    const bins = histogram(series, count);
    if (count) assert.equal(bins.length, count);
    assert.deepEqual(
      series.map((_, i) => bins.reduce((sum, bin) => sum + bin.counts[i], 0)),
      [11, 3],
    );
    assert.equal(bins.at(-1)!.counts[1], 3, "the largest value is in range");
  }
  assert.deepEqual(histogram([]), []);
  // One repeated value still gets a bar.
  const same = histogram([{ name: "a", values: [2, 2] }]);
  assert.equal(
    same.reduce((sum, bin) => sum + bin.counts[0], 0),
    2,
  );
});

test("bars start at zero and hidden series do not stretch the chart", () => {
  const chart: Chart = {
    kind: "bars",
    labels: ["x"],
    series: [
      { name: "small", values: [2] },
      { name: "large", values: [100] },
    ],
  };
  const all = measure(chart, []);
  assert.equal(all.y[0], 0);
  assert.ok(all.y[1] >= 100);
  const some = measure(chart, ["large"]);
  assert.deepEqual(some.active, [0]);
  assert.ok(some.y[1] < 3);
});

test("points without a chart stay in the plot that older notebooks use", () => {
  const recorder = chartRecorder();
  recorder.point("wave", 0, 1);
  recorder.point("wave", 1, NaN);
  recorder.point("wave", 1, 2);
  assert.deepEqual(recorder.take(), {
    series: [
      {
        name: "wave",
        points: [
          [0, 1],
          [1, 2],
        ],
      },
    ],
    charts: [],
  });
  assert.deepEqual(recorder.take(), { series: [], charts: [] });
});

test("each kind of data gets its own chart, and titles go to the next one", () => {
  const recorder = chartRecorder();
  recorder.start({ title: "Sales", x: "Month", y: "Euros" });
  recorder.bar("2025", "Jan", 3);
  recorder.bar("2026", "Feb", 5);
  recorder.bar("2025", "Jan", 4);
  recorder.sample("noise", 1);
  recorder.bins(10);
  recorder.heatmap("map", [1, NaN, 1 / 3, 4], 2);
  recorder.start({ title: "Lines" });
  recorder.point("a", 0, 0);
  const { charts, series } = recorder.take();
  assert.deepEqual(series, []);
  assert.deepEqual(charts, [
    {
      title: "Sales",
      x: "Month",
      y: "Euros",
      kind: "bars",
      labels: ["Jan", "Feb"],
      series: [
        { name: "2025", values: [4, null] },
        { name: "2026", values: [null, 5] },
      ],
    },
    {
      kind: "histogram",
      bins: 10,
      series: [{ name: "noise", values: [1] }],
    },
    {
      kind: "heatmap",
      name: "map",
      columns: 2,
      values: [1, null, 0.333333, 4],
    },
    {
      title: "Lines",
      kind: "lines",
      series: [{ name: "a", points: [[0, 0]] }],
    },
  ]);
  assert.deepEqual(readCharts(JSON.parse(JSON.stringify(charts))), charts);
});

test("a runaway program reaches a clear chart limit", () => {
  const points = chartRecorder();
  assert.throws(() => {
    for (;;) points.point("a", 1, 1);
  }, /20,000 points/);
  const labels = chartRecorder();
  assert.throws(() => {
    for (let i = 0; ; i++) labels.bar("a", "label " + i, 1);
  }, /200 labels/);
  const many = chartRecorder();
  assert.throws(() => {
    for (;;) many.heatmap("a", [1], 1);
  }, /16 charts/);
  const cells = chartRecorder();
  assert.throws(
    () => cells.heatmap("a", Array(chartLimits.cells + 1).fill(0), 1),
    /65,536/,
  );
  assert.throws(() => chartRecorder().bins(201), /200/);
});

test("saved charts keep known fields only and reject damaged data", () => {
  const bars = { kind: "bars", labels: ["a"], series: [] };
  assert.deepEqual(readCharts([{ ...bars, script: "x" }]), [bars]);
  const bad: unknown[] = [
    null,
    { kind: "pie" },
    { ...bars, title: 3 },
    { ...bars, series: [{ name: "s", values: [1, 2] }] },
    { ...bars, series: [{ name: "s", values: ["1"] }] },
    { kind: "histogram", bins: 0, series: [] },
    { kind: "histogram", series: [{ name: "s", values: [null] }] },
    { kind: "heatmap", name: "h", columns: 2, values: [1, 2, 3] },
    { kind: "heatmap", name: "h", columns: 0, values: [1] },
    { kind: "lines", series: [{ name: "s", points: [[1]] }] },
  ];
  for (const chart of bad)
    assert.throws(() => readCharts([chart]), /Invalid/, JSON.stringify(chart));
});
