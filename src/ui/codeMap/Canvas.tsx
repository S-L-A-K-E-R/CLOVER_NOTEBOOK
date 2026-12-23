import {
  Focus,
  Maximize,
  Minus,
  Plus,
  RotateCcw,
  Download,
  Variable,
} from "lucide-react";
import { IconButton } from "../common";
import { rem } from "../scale";
import { Drawing, Paper, saveSvg, viewBox } from "./Drawing";
import { useMapView, type Interaction } from "./useMapView";

export function Canvas(
  props: Interaction & {
    title: string;
    reset: () => void;
    toggleFocus: () => void;
    toggleVariables: () => void;
    limited: boolean;
  },
) {
  const {
    diagram,
    selected,
    title,
    variables,
    focus,
    limited,
    toggleVariables,
    toggleFocus,
    reset,
  } = props;
  const {
    svg,
    events,
    box,
    view,
    frame,
    zoomTo,
    centerSelection,
    fitDiagram,
    resetView,
  } = useMapView(props);
  return (
    <section className="map-work" aria-label="Diagram">
      <div className="map-options">
        <button
          aria-pressed={variables}
          onClick={toggleVariables}
          title="Show parameters, variables and return values"
        >
          <Variable /> Variables
        </button>
        <button
          aria-pressed={focus}
          disabled={limited}
          onClick={toggleFocus}
          title={
            limited
              ? "Large map · Search for a block to focus on"
              : "Show only the selected block and its connections"
          }
        >
          <Focus /> Focus
        </button>
        <span className="fill" />
        <button
          className="map-export"
          aria-label="Download SVG"
          title="Download the diagram as SVG"
          onClick={() => saveSvg(svg.current!, diagram, title)}
        >
          <Download /> <span>SVG</span>
        </button>
      </div>
      <div className="map-stage">
        <svg
          ref={svg}
          role="group"
          aria-label="Code diagram"
          width="100%"
          height="100%"
          viewBox={viewBox(box)}
          style={{
            backgroundSize:
              rem(Math.max(15, 20 * view.zoom)) +
              " " +
              rem(Math.max(15, 20 * view.zoom)),
            backgroundPosition:
              rem(-box.x * view.zoom) + " " + rem(-box.y * view.zoom),
          }}
          {...events}
        >
          <title>{title} · Code map</title>
          <desc>
            Solid arrows show calls. Dashed arrows show references. Select a
            symbol for its source locations.
          </desc>
          <Paper frame={frame} title={title} />
          <Drawing
            diagram={diagram}
            selected={selected}
            variables={variables}
          />
        </svg>
      </div>
      <div className="map-controls">
        <IconButton
          label="Zoom out"
          textLabel="−"
          onClick={() => zoomTo(view.zoom / 1.2)}
        >
          <Minus />
        </IconButton>
        <button
          className="map-percent"
          aria-label="Actual size"
          title="Actual size · Center selection"
          onClick={centerSelection}
        >
          {Math.round(view.zoom * 100)}%
        </button>
        <IconButton
          label="Zoom in"
          textLabel="+"
          onClick={() => zoomTo(view.zoom * 1.2)}
        >
          <Plus />
        </IconButton>
        <span className="separator" />
        <IconButton label="Fit diagram" textLabel="Fit" onClick={fitDiagram}>
          <Maximize />
        </IconButton>
        <IconButton
          label="Reset layout"
          textLabel="Reset"
          onClick={() => {
            reset();
            resetView();
          }}
        >
          <RotateCcw />
        </IconButton>
        <span className="fill" />
        <span className="map-key">Calls</span>
        <span className="map-key uses">Uses</span>
      </div>
    </section>
  );
}
