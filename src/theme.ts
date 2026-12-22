// Themes and the colors people can change. Everything here is plain data and
// functions; src/ui/useTheme.ts applies the result to the page.

// Every key becomes a CSS variable of the same name, such as var(--accent).
const dark = {
  bg: "#111318",
  bar: "#17191f",
  side: "#15171d",
  rail: "#14161b",
  panel: "#1a1d24",
  cell: "#191c23",
  chart: "#16191f",
  pop: "#20232b",
  field: "#12151a",
  edge: "#2b2e37",
  line: "#343842",
  fg: "#e8eaf0",
  soft: "#c3c7d1",
  muted: "#9299aa",
  dull: "#80899b",
  hint: "#6e788a",
  hover: "#ffffff0b",
  pick: "#ffffff12",
  focus: "#3b886c",
  shade: "#5ee4ad14",
  accent: "#65e1b0",
  solid: "#64e3af",
  "solid-hover": "#87f3c8",
  "on-solid": "#0b3828",
  code: "#e0e5ef",
  punct: "#c4cbd7",
  meta: "#e993b6",
  keyword: "#c7a2ff",
  type: "#85bdff",
  fn: "#84ceff",
  string: "#9dddb1",
  number: "#f7b981",
  comment: "#8996aa",
  "doc-comment": "#72d6cc",
  bad: "#ff8b92",
  warn: "#eeb76e",
  select: "#36556d",
  shadow: "0 12px 42px #0006, 0 2px 6px #0002",
};
export type Palette = Record<keyof typeof dark, string>;

const light: Palette = {
  bg: "#fcfcfe",
  bar: "#f4f6f8",
  side: "#f7f8fa",
  rail: "#f2f4f7",
  panel: "#ffffff",
  cell: "#ffffff",
  chart: "#fcfdff",
  pop: "#ffffff",
  field: "#ffffff",
  edge: "#e0e4ea",
  line: "#d5dbe3",
  fg: "#202735",
  soft: "#384455",
  muted: "#5e697c",
  dull: "#657185",
  hint: "#778393",
  hover: "#152a490b",
  pick: "#152a4914",
  focus: "#5ea990",
  shade: "#1ab18019",
  accent: "#087c58",
  solid: "#64e3af",
  "solid-hover": "#87f3c8",
  "on-solid": "#0b3828",
  code: "#293549",
  punct: "#4a5362",
  meta: "#b52465",
  keyword: "#7b3fb3",
  type: "#175cb8",
  fn: "#005da7",
  string: "#16804b",
  number: "#ae5100",
  comment: "#738194",
  "doc-comment": "#06726e",
  bad: "#ba2536",
  warn: "#995700",
  select: "#cce5ff",
  shadow: "0 10px 38px #1e3c5a21, 0 2px 6px #0001",
};

// Monokai's warm hues on a lighter gray. The pink and purple are softened too,
// because the originals are hard to read once the background is lighter.
const monokai: Palette = {
  bg: "#34352f",
  bar: "#3b3c35",
  side: "#383932",
  rail: "#35362f",
  panel: "#3e3f38",
  cell: "#3b3c35",
  chart: "#373831",
  pop: "#45463e",
  field: "#2f302a",
  edge: "#4b4c43",
  line: "#58594f",
  fg: "#f8f8f2",
  soft: "#dcdcd2",
  muted: "#b8b8aa",
  dull: "#aaaa9c",
  hint: "#9a9a8c",
  hover: "#ffffff0d",
  pick: "#ffffff17",
  focus: "#87a83f",
  shade: "#a6e22e1c",
  accent: "#b5e655",
  solid: "#a6e22e",
  "solid-hover": "#bdf04f",
  "on-solid": "#232a0c",
  code: "#f8f8f2",
  punct: "#dfdfd6",
  meta: "#ff9dbb",
  keyword: "#ff86ac",
  type: "#78dff2",
  fn: "#b4e85a",
  string: "#efe18a",
  number: "#c9a9ff",
  comment: "#a9a690",
  "doc-comment": "#8fd9c0",
  bad: "#ff9a9a",
  warn: "#ffb86b",
  select: "#5b5c50",
  shadow: "0 12px 42px #0005, 0 2px 6px #0002",
};

export type Scheme = "dark" | "light";
type Theme = { name: string; scheme: Scheme; colors: Palette };
export const themes = {
  light: { name: "Light", scheme: "light", colors: light },
  dark: { name: "Dark", scheme: "dark", colors: dark },
  monokai: { name: "Monokai Soft", scheme: "dark", colors: monokai },
} satisfies Record<string, Theme>;
export type ThemeId = keyof typeof themes;
export const themeIds = Object.keys(themes) as ThemeId[];

export const customizable = [
  { key: "bg", name: "Background" },
  { key: "fg", name: "Text" },
  { key: "accent", name: "Accent" },
  { key: "keyword", name: "Keywords" },
  { key: "type", name: "Types" },
  { key: "fn", name: "Functions" },
  { key: "string", name: "Strings" },
  { key: "number", name: "Numbers" },
  { key: "meta", name: "Preprocessor" },
  { key: "comment", name: "Comments" },
  { key: "doc-comment", name: "Documentation" },
] as const satisfies { key: keyof Palette; name: string }[];
export type ColorKey = (typeof customizable)[number]["key"];
export type CustomColors = Partial<Record<ColorKey, string>>;
export type ThemeColors = Partial<Record<ThemeId, CustomColors>>;
export type ThemeSettings = { theme: ThemeId; themeColors: ThemeColors };

export function nextTheme(theme: ThemeId): ThemeId {
  const order: ThemeId[] = ["dark", "light", "monokai"];
  return order[(order.indexOf(theme) + 1) % order.length];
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

export function resolveTheme({ theme, themeColors }: ThemeSettings): {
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
  { theme, themeColors }: ThemeSettings,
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
export function restoreTheme(saved: {
  theme?: unknown;
  themeColors?: unknown;
}): ThemeSettings {
  const theme = themeIds.find((id) => id === saved.theme) ?? "dark";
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
  return { theme, themeColors };
}
