import { Minus, Plus } from "lucide-react";
import { changeZoom, defaultZoom, type ZoomChange } from "../zoom";
import { t } from "../i18n/translate";

// The View menu's zoom row. It keeps the menu open so several steps are easy.
export function ZoomControl({
  zoom,
  change,
}: {
  zoom: number;
  change: (step: ZoomChange) => void;
}) {
  return (
    <div className="zoom-row" role="group" aria-label={t("Zoom")}>
      <span>{t("Zoom")}</span>
      <span className="fill" />
      <button
        role="menuitem"
        aria-label={t("Zoom out")}
        title={t("Zoom out (Alt+Shift+−)")}
        disabled={changeZoom(zoom, "out") === zoom}
        onClick={() => change("out")}
      >
        <Minus />
      </button>
      <button
        role="menuitem"
        className="zoom-value"
        aria-label={t("Reset zoom, now {zoom}%", { zoom })}
        title={t("Reset to {defaultZoom}% (Alt+Shift+0)", { defaultZoom })}
        onClick={() => change("reset")}
      >
        {zoom}%
      </button>
      <button
        role="menuitem"
        aria-label={t("Zoom in")}
        title={t("Zoom in (Alt+Shift+=)")}
        disabled={changeZoom(zoom, "in") === zoom}
        onClick={() => change("in")}
      >
        <Plus />
      </button>
    </div>
  );
}
