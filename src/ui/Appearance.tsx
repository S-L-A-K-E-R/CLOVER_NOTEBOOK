import { RotateCcw } from "lucide-react";
import type { Settings } from "../model";
import {
  chooseTheme,
  customizable,
  hardToRead,
  resolveTheme,
  withColor,
} from "../theme";
import { themeIds, themes, type Scheme, type ThemeId } from "../themes";
import { IconButton } from "./common";
import { GlassControl } from "./liquidGlass/GlassControl";
import { MotionControl } from "./MotionControl";
import "./appearance.css";
import { msg, t } from "../i18n/translate";

const schemes: [Scheme, string, string][] = [
  ["light", msg("Light themes"), msg("Light")],
  ["dark", msg("Dark themes"), msg("Dark")],
];

const accents = [
  [msg("Mint accent"), msg("Mint"), "#0ae2a2"],
  [msg("Blue accent"), msg("Blue"), "#6cb2ff"],
  [msg("Purple accent"), msg("Purple"), "#b79bff"],
  [msg("Pink accent"), msg("Pink"), "#ff86ac"],
  [msg("Orange accent"), msg("Orange"), "#ffa657"],
  [msg("Yellow accent"), msg("Yellow"), "#e9d66b"],
] as const;

function Preview({
  colors,
}: {
  colors: ReturnType<typeof resolveTheme>["colors"];
}) {
  return (
    <span
      className="theme-preview"
      aria-hidden="true"
      style={{
        background: colors.bg,
        color: colors.code,
        borderColor: colors.line,
      }}
    >
      <span>
        <i style={{ color: colors.type }}>int</i>{" "}
        <i style={{ color: colors.fn }}>main</i>()
      </span>
      <span>
        <i style={{ color: colors.keyword }}>return</i>{" "}
        <i style={{ color: colors.number }}>0</i>;
      </span>
    </span>
  );
}

export function Appearance({
  settings,
  change,
}: {
  settings: Settings;
  change: (patch: Partial<Settings>) => void;
}) {
  const { theme, themeColors } = settings;
  const custom = themeColors[theme] ?? {};
  const { colors } = resolveTheme(settings);
  const unclear = hardToRead(colors);
  const setColor = (
    key: (typeof customizable)[number]["key"],
    color?: string,
  ) =>
    change({
      themeColors: withColor(settings, key, color),
      themeFromSystem: false,
    });
  const card = (id: ThemeId) => (
    <button
      key={id}
      aria-pressed={theme === id}
      className={theme === id ? "picked" : ""}
      onClick={() => change(chooseTheme(settings, id))}
    >
      <Preview colors={resolveTheme({ theme: id, themeColors }).colors} />
      {t(themes[id].name)}
    </button>
  );
  return (
    <>
      {schemes.map(([scheme, label, name]) => (
        <div
          key={scheme}
          className="theme-group"
          role="group"
          aria-label={t(label)}
        >
          <h3>{t(name)}</h3>
          <div className="theme-cards">
            {themeIds.filter((id) => themes[id].scheme === scheme).map(card)}
          </div>
        </div>
      ))}
      <div className="accents" role="group" aria-label={t("Accent color")}>
        <span>{t("Accent")}</span>
        {accents.map(([label, name, color]) => (
          <button
            key={name}
            title={t(name)}
            aria-label={t(label)}
            aria-pressed={custom.accent === color}
            style={{ background: color }}
            onClick={() => setColor("accent", color)}
          />
        ))}
      </div>
      <MotionControl
        speed={settings.motionSpeed}
        change={(motionSpeed) => change({ motionSpeed })}
      />
      <GlassControl settings={settings} change={change} />
      <h3 className="colors-title">
        {t("{theme} colors", { theme: themes[theme].name })}
        <button
          disabled={!Object.keys(custom).length}
          onClick={() =>
            change({ themeColors: { ...themeColors, [theme]: {} } })
          }
        >
          <RotateCcw />
          {t("Reset all")}
        </button>
      </h3>
      <p className="muted">
        {t("Pick a color to change it. Each theme keeps its own colors.")}
      </p>
      <div className="theme-colors">
        {customizable.map(({ key, name }) => (
          <div key={key}>
            <label>
              <input
                type="color"
                value={custom[key] ?? colors[key]}
                onChange={(e) => setColor(key, e.target.value)}
              />
              {t(name)}
            </label>
            {custom[key] && (
              <IconButton
                label={t("Reset color · {name}", { name: t(name) })}
                textLabel={t("Reset")}
                onClick={() => setColor(key)}
              >
                <RotateCcw />
              </IconButton>
            )}
          </div>
        ))}
      </div>
      {unclear.length > 0 && (
        <p className="color-warning" role="status">
          {t("Hard to read on this background: {colors}.", {
            colors: unclear.map((name) => t(name)).join(", "),
          })}
        </p>
      )}
    </>
  );
}
