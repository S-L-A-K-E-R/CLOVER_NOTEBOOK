import { useId, useLayoutEffect } from "react";
import { minimapRanges, type MinimapLook } from "../minimap";
import "./minimapControls.css";
import { msg, t } from "../i18n/translate";

const rows = [
  { key: "transparency", name: msg("Transparency") },
  { key: "size", name: msg("Size") },
] as const;

// Every minimap on the page reads its look from the root element.
export function useMinimapLook({ transparency, size }: MinimapLook) {
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    style.setProperty("--minimap-opacity", String(1 - transparency / 100));
    style.setProperty("--minimap-size", String(size / 100));
  }, [transparency, size]);
}

// The same two sliders in Settings and in the minimap's right-click menu.
export function MinimapControls({
  look,
  change,
  hidden = false,
}: {
  look: MinimapLook;
  change: (look: MinimapLook) => void;
  // Whether the minimap is turned off
  hidden?: boolean;
}) {
  const id = useId();
  return (
    <div
      className="minimap-controls"
      role="group"
      aria-labelledby={id + "-title"}
      aria-describedby={hidden ? id + "-hidden" : undefined}
    >
      <span id={id + "-title"}>{t("Minimap")}</span>
      {hidden && (
        <small id={id + "-hidden"}>
          {t("It is turned off. Choose View, then Minimap, to show it.")}
        </small>
      )}
      {rows.map(({ key, name }) => (
        <label key={key}>
          <span>{t(name)}</span>
          <input
            type="range"
            {...minimapRanges[key]}
            value={look[key]}
            disabled={hidden}
            aria-valuetext={look[key] + "%"}
            onChange={(e) => change({ ...look, [key]: +e.target.value })}
          />
          <output>{look[key]}%</output>
        </label>
      ))}
    </div>
  );
}
