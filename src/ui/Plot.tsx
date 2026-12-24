import { useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download, Expand, RotateCcw } from "lucide-react";
import { describe, type Chart } from "../charts";
import type { Series } from "../model";
import { download, IconButton, Modal } from "./common";
import { measure, paint, readAt, seriesColor } from "./paintChart";
import { viewOf } from "./childWindow";
import { interfaceScale, rem } from "./scale";
import { ThemePalette } from "./useTheme";
import { t } from "../i18n/translate";

// Every chart of a cell or program, in the order they were started. Points
// added without starting a chart come first.
export function Plots({
  series,
  charts = [],
}: {
  series: Series[];
  charts?: Chart[];
}) {
  const all = useMemo<Chart[]>(
    () => (series.length ? [{ kind: "lines", series }, ...charts] : charts),
    [series, charts],
  );
  return all.map((chart, i) => <Plot key={i} chart={chart} />);
}

function Plot({ chart, large = false }: { chart: Chart; large?: boolean }) {
  const colors = useContext(ThemePalette);
  const ref = useRef<HTMLCanvasElement>(null);
  const [pointer, point] = useState<{ x: number; y: number }>(),
    [expanded, expand] = useState(false),
    [hidden, hide] = useState<string[]>([]);
  // Draw at the design size, then enlarge everything by the interface scale.
  const [size, resize] = useState({ width: 800, height: 210, scale: 1 });
  const view = useMemo(() => measure(chart, hidden), [chart, hidden]);
  const reading = pointer && readAt(view, size, pointer);
  const series = chart.kind === "heatmap" ? [] : chart.series;

  useLayoutEffect(() => {
    const canvas = ref.current!;
    const observer = new (viewOf(canvas).ResizeObserver)(([entry]) => {
      const scale = interfaceScale(canvas);
      const { width, height } = entry.contentRect;
      resize({ width: width / scale, height: height / scale, scale });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  function draw(canvas: HTMLCanvasElement, scale: number, inspect = false) {
    canvas.width = size.width * scale;
    canvas.height = size.height * scale;
    const c = canvas.getContext("2d")!;
    c.scale(scale, scale);
    paint(c, view, size, colors, inspect ? pointer : undefined);
  }
  useLayoutEffect(() => {
    const canvas = ref.current!;
    draw(canvas, (viewOf(canvas).devicePixelRatio || 1) * size.scale, true);
  });
  function save() {
    const canvas = document.createElement("canvas");
    draw(canvas, 2);
    const c = canvas.getContext("2d")!;
    c.globalCompositeOperation = "destination-over";
    c.fillStyle = colors.cell;
    c.fillRect(0, 0, size.width, size.height);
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
              title={t("Toggle {name}", { name: s.name })}
              onClick={() =>
                hide(
                  hidden.includes(s.name)
                    ? hidden.filter((x) => x !== s.name)
                    : [...hidden, s.name],
                )
              }
            >
              <i style={{ background: seriesColor(i) }} />
              {s.name}
            </button>
          ))}
          {chart.kind === "heatmap" && (
            <span className="legend-name">{chart.name}</span>
          )}
          {hidden.length > 0 && (
            <IconButton
              label={t("Reset series")}
              textLabel={t("Reset")}
              onClick={() => hide([])}
            >
              <RotateCcw />
            </IconButton>
          )}
        </div>
        <IconButton
          label={t("Download plot as PNG")}
          textLabel={t("PNG")}
          onClick={save}
        >
          <Download />
        </IconButton>
        {!large && (
          <IconButton
            label={t("Expand plot")}
            textLabel={t("Expand")}
            onClick={() => expand(true)}
          >
            <Expand />
          </IconButton>
        )}
      </div>
      <canvas
        aria-label={describe(chart)}
        role="img"
        ref={ref}
        onPointerMove={(e) => {
          const { left, top } = e.currentTarget.getBoundingClientRect();
          point({
            x: (e.clientX - left) / size.scale,
            y: (e.clientY - top) / size.scale,
          });
        }}
        onPointerLeave={() => point(undefined)}
      />
      {reading && (
        <div
          className="probe"
          style={
            pointer.x > size.width / 2
              ? { right: rem(size.width - pointer.x + 14) }
              : { left: rem(pointer.x + 14) }
          }
        >
          {reading.title}
          {reading.rows.map((row, i) => (
            <div key={i}>
              {t("{name} &nbsp; {value}", { name: row.name, value: row.value })}
            </div>
          ))}
        </div>
      )}
      {expanded && (
        <Modal
          wide
          close={() => expand(false)}
          title={chart.title ?? t("Plot")}
        >
          <Plot chart={chart} large />
        </Modal>
      )}
    </div>
  );
}
