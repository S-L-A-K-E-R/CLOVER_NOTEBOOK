// Which theme is used and the colors people change in it. Everything here is
// plain functions; src/themes.ts holds the themes and src/ui/useTheme.ts applies
// the result to the page.
import {
  themeIds,
  themes,
  type Palette,
  type Scheme,
  type Theme,
  type ThemeId,
} from "./themes.ts";
import { msg } from "./i18n/translate.ts";

export const customizable = [
  { key: "bg", name: msg("Background") },
  { key: "fg", name: msg("Text") },
  { key: "accent", name: msg("Accent") },
  { key: "keyword", name: msg("Keywords") },
  { key: "type", name: msg("Types") },
  { key: "fn", name: msg("Functions") },
  { key: "string", name: msg("Strings") },
  { key: "number", name: msg("Numbers") },
  { key: "meta", name: msg("Preprocessor") },
  { key: "comment", name: msg("Comments") },
  { key: "doc-comment", name: msg("Documentation") },
] as const satisfies { key: keyof Palette; name: string }[];
export type ColorKey = (typeof customizable)[number]["key"];
export type CustomColors = Partial<Record<ColorKey, string>>;
export type ThemeColors = Partial<Record<ThemeId, CustomColors>>;
export type ThemeSettings = {
  theme: ThemeId;
  // The last theme used on the other side, light or dark. The theme button
  // switches to it, so it goes back and forth between two favorites.
  otherTheme: ThemeId;
  themeColors: ThemeColors;
  // Nobody has chosen a theme or a color yet, so each start picks the default
  // that fits the computer. Settings from before this existed count as chosen.
  themeFromSystem: boolean;
};
type ThemeChoice = Pick<ThemeSettings, "theme" | "otherTheme">;

export function defaultTheme(system: Scheme): ThemeSettings {
  const [theme, otherTheme] =
    system === "dark"
      ? (["gray", "light"] as const)
      : (["light", "gray"] as const);
  return { theme, otherTheme, themeColors: {}, themeFromSystem: true };
}

export function chooseTheme(
  { theme, otherTheme }: ThemeChoice,
  chosen: ThemeId,
): ThemeChoice & { themeFromSystem: false } {
  const crosses = themes[chosen].scheme !== themes[theme].scheme;
  return {
    theme: chosen,
    otherTheme: crosses ? theme : otherTheme,
    themeFromSystem: false,
  };
}

type Rgb = [number, number, number];
const channels = (color: string): Rgb => [
  parseInt(color.slice(1, 3), 16),
  parseInt(color.slice(3, 5), 16),
  parseInt(color.slice(5, 7), 16),
];
const hex = (rgb: number[]) =>
  "#" +
  rgb
    .map((n) =>
      Math.round(Math.max(0, Math.min(255, n)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
// Moves `from` toward `to`. An amount of 0 keeps it and 1 replaces it.
export function mix(from: string, to: string, amount: number) {
  const target = channels(to);
  return hex(channels(from).map((n, i) => n + (target[i] - n) * amount));
}
function luminance(color: string) {
  const [r, g, b] = channels(color).map((n) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// WCAG contrast ratio, from 1 (identical) to 21 (black on white).
export function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

const surfaces = [
  "bar",
  "side",
  "rail",
  "panel",
  "cell",
  "chart",
  "pop",
  "field",
  "edge",
  "line",
] as const satisfies (keyof Palette)[];

export function resolveTheme({
  theme,
  themeColors,
}: Pick<ThemeSettings, "theme" | "themeColors">): {
  scheme: Scheme;
  colors: Palette;
} {
  const custom = themeColors[theme] ?? {};
  let base: Theme = themes[theme];
  if (custom.bg) {
    const scheme =
      contrast(custom.bg, "#ffffff") > contrast(custom.bg, "#000000")
        ? "dark"
        : "light";
    // A light background on a dark theme (or the reverse) would hide the text,
    // so the colors that were not chosen come from the theme that fits.
    if (scheme !== base.scheme) base = themes[scheme];
  }
  const colors = { ...base.colors };
  if (custom.bg) {
    // Keep each surface as far from the background as the theme had it.
    const from = channels(colors.bg),
      to = channels(custom.bg);
    for (const key of surfaces)
      colors[key] = hex(
        channels(colors[key]).map((n, i) => n - from[i] + to[i]),
      );
    colors.bg = custom.bg;
  }
  if (custom.fg) {
    colors.fg = colors.code = custom.fg;
    colors.soft = mix(custom.fg, colors.bg, 0.15);
    colors.punct = mix(custom.fg, colors.bg, 0.15);
    colors.muted = mix(custom.fg, colors.bg, 0.35);
    colors.dull = mix(custom.fg, colors.bg, 0.42);
    colors.hint = mix(custom.fg, colors.bg, 0.5);
  }
  if (custom.accent) {
    const readable = (["#ffffff", "#10151c"] as const).toSorted(
      (a, b) => contrast(b, custom.accent!) - contrast(a, custom.accent!),
    )[0];
    colors.solid = custom.accent;
    // Accent text needs more contrast than a button does, so a pale accent gets
    // a darker shade on a light background, and a dark one a lighter shade.
    const toward = base.scheme === "light" ? "#000000" : "#ffffff";
    let amount = 0;
    do {
      colors.accent = mix(custom.accent, toward, amount);
      amount += 0.05;
    } while (amount <= 1 && contrast(colors.accent, colors.bg) < 4.5);
    colors["on-solid"] = readable;
    // Hovering moves away from the label color, so the label stays readable.
    colors["solid-hover"] = mix(
      custom.accent,
      readable === "#ffffff" ? "#000000" : "#ffffff",
      0.2,
    );
    colors.focus = mix(custom.accent, colors.bg, 0.4);
    colors.shade = custom.accent + "1c";
  }
  for (const { key } of customizable)
    if (key !== "accent" && custom[key]) colors[key] = custom[key];
  return { scheme: base.scheme, colors };
}

// Names the colors that are hard to tell from the background.
export function hardToRead(colors: Palette) {
  return customizable
    .filter(({ key }) => key !== "bg" && contrast(colors[key], colors.bg) < 3)
    .map(({ name }) => name);
}

// Returns the settings with one color changed, or back to the theme's own.
export function withColor(
  { theme, themeColors }: Pick<ThemeSettings, "theme" | "themeColors">,
  key: ColorKey,
  color?: string,
): ThemeColors {
  const { [key]: _, ...rest } = themeColors[theme] ?? {};
  return {
    ...themeColors,
    [theme]: color ? { ...rest, [key]: color } : rest,
  };
}

// Saved settings can come from another version, so keep only what this one knows.
export function restoreTheme(
  saved: { [key in keyof ThemeSettings]?: unknown },
  system: Scheme,
): ThemeSettings {
  if (saved.themeFromSystem === true) return defaultTheme(system);
  const theme = themeIds.find((id) => id === saved.theme) ?? "dark";
  const { scheme } = themes[theme];
  const otherTheme =
    themeIds.find(
      (id) => id === saved.otherTheme && themes[id].scheme !== scheme,
    ) ?? (scheme === "dark" ? "light" : "dark");
  const themeColors: ThemeColors = {};
  for (const id of themeIds) {
    const colors = (saved.themeColors as ThemeColors | undefined)?.[id];
    if (!colors) continue;
    const valid = customizable.flatMap(({ key }) => {
      const color: unknown = colors[key];
      return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)
        ? [[key, color]]
        : [];
    });
    if (valid.length) themeColors[id] = Object.fromEntries(valid);
  }
  return { theme, otherTheme, themeColors, themeFromSystem: false };
}
