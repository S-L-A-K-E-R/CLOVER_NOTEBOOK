import { useId, useLayoutEffect, useRef } from "react";
import { glassRange } from "../../glassTransparency";
import type { Settings } from "../../model";
import { Fold } from "../Fold";
import { liquidGlass } from "./liquidGlass";
import "./glassControl.css";
import { keyHint } from "../common";
import { t } from "../../i18n/translate";

// A small menu over a lot of code, because Settings covers the real page.
function Sample() {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => liquidGlass(menu.current!), []);
  return (
    <div className="glass-sample" data-glass="liquid" aria-hidden="true">
      <pre>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <span key={n}>
            <i style={{ color: "var(--type)" }}>double</i> total{n} ={" "}
            <i style={{ color: "var(--fn)" }}>measure</i>(signal, frequency *{" "}
            <i style={{ color: "var(--number)" }}>{n * 440}</i>);{" "}
            <i style={{ color: "var(--keyword)" }}>return</i> total{n};{"\n"}
          </span>
        ))}
      </pre>
      <div className="popover" ref={menu}>
        {[
          [t("Go to definition"), "F12"],
          [t("Find references"), "Shift F12"],
          [t("Rename symbol"), "F2"],
        ].map(([name, key]) => (
          <span key={name}>
            {name}
            {keyHint(key)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function GlassControl({
  settings,
  change,
}: {
  settings: Settings;
  change: (patch: Partial<Settings>) => void;
}) {
  const id = useId();
  const { liquidGlass: on, glassTransparency: transparency } = settings;
  return (
    <div className="glass-control">
      <label className="pref">
        <span>
          {t("Liquid glass menus")}
          <small>
            {t(
              "Menus like thick glass that bends the page behind their edges.",
            )}
          </small>
        </span>
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => change({ liquidGlass: e.target.checked })}
        />
      </label>
      <Fold open={on}>
        <div className="glass-transparency">
          <label htmlFor={id}>{t("Glass transparency")}</label>
          <input
            id={id}
            type="range"
            {...glassRange}
            value={transparency}
            aria-valuetext={transparency + "%"}
            onChange={(e) => change({ glassTransparency: +e.target.value })}
          />
          <output htmlFor={id}>{transparency}%</output>
        </div>
        <Sample />
      </Fold>
    </div>
  );
}
