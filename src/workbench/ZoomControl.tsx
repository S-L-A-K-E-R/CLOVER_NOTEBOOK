import { Minus, Plus } from "lucide-react";
import { changeZoom, defaultZoom, type ZoomChange } from "../zoom";

// The View menu's zoom row. It keeps the menu open so several steps are easy.
export function ZoomControl({
  zoom,
  change,
}: {
  zoom: number;
  change: (step: ZoomChange) => void;
}) {
  return (
    <div className="zoom-row" role="group" aria-label="Zoom">
      <span>Zoom</span>
      <span className="fill" />
      <button
        role="menuitem"
        aria-label="Zoom out"
        title="Zoom out (Alt+Shift+−)"
        disabled={changeZoom(zoom, "out") === zoom}
        onClick={() => change("out")}
      >
        <Minus />
      </button>
      <button
        role="menuitem"
        className="zoom-value"
        aria-label={`Reset zoom, now ${zoom}%`}
        title={`Reset to ${defaultZoom}% (Alt+Shift+0)`}
        onClick={() => change("reset")}
      >
        {zoom}%
      </button>
      <button
        role="menuitem"
        aria-label="Zoom in"
        title="Zoom in (Alt+Shift+=)"
        disabled={changeZoom(zoom, "in") === zoom}
        onClick={() => change("in")}
      >
        <Plus />
      </button>
    </div>
  );
}
