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
import { rich } from "../i18n/rich";
import { t } from "../i18n/translate";

const schemes: [Scheme, string][] = [
  ["light", "Light"],
  ["dark", "Dark"],
];

const accents = [
  ["Mint", "#0ae2a2"],
  ["Blue", "#6cb2ff"],
  ["Purple", "#b79bff"],
  ["Pink", "#ff86ac"],
  ["Orange", "#ffa657"],
  ["Yellow", "#e9d66b"],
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
        <i style={{ color: colors.type }}>{t("int")}</i>{" "}
        <i style={{ color: colors.fn }}>{t("main")}</i>()
      </span>
      <span>
        <i style={{ color: colors.keyword }}>{t("return")}</i>{" "}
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
      {themes[id].name}
    </button>
  );
  return (
    <>
      {schemes.map(([scheme, name]) => (
        <div
          key={scheme}
          className="theme-group"
          role="group"
          aria-label={t("{name} themes", { name })}
        >
          <h3>{name}</h3>
          <div className="theme-cards">
            {themeIds.filter((id) => themes[id].scheme === scheme).map(card)}
          </div>
        </div>
      ))}
      <div className="accents" role="group" aria-label={t("Accent color")}>
        <span>{t("Accent")}</span>
        {accents.map(([name, color]) => (
          <button
            key={name}
            title={name}
            aria-label={t("{name} accent", { name })}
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
        {rich("{name} colors<button>{icon}Reset all</button>", {
          name: themes[theme].name,
          icon: <RotateCcw />,
          button: (text) => (
            <button
              disabled={!Object.keys(custom).length}
              onClick={() =>
                change({ themeColors: { ...themeColors, [theme]: {} } })
              }
            >
              {text}
            </button>
          ),
        })}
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
              {name}
            </label>
            {custom[key] && (
              <IconButton
                label={t("Reset {value} color", { value: name.toLowerCase() })}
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
          {rich("Hard to read on this background: {value}.", {
            value: unclear.join(", "),
          })}
        </p>
      )}
    </>
  );
}
