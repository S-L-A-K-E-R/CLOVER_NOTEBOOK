import assert from "node:assert/strict";
import test from "node:test";
import {
  contrast,
  hardToRead,
  nextTheme,
  resolveTheme,
  restoreTheme,
  themeIds,
  themes,
  withColor,
} from "../src/theme.ts";

test("every built-in theme keeps text readable on its background", () => {
  for (const id of themeIds) {
    const { colors } = resolveTheme({ theme: id, themeColors: {} });
    assert.deepEqual(colors, themes[id].colors);
    assert.deepEqual(hardToRead(colors), []);
    assert.ok(contrast(colors["on-solid"], colors.solid) >= 4.5, id);
  }
  const { colors } = themes.monokai;
  for (const key of [
    "fg",
    "soft",
    "muted",
    "accent",
    "code",
    "keyword",
    "type",
    "fn",
    "string",
    "number",
    "meta",
    "comment",
    "doc-comment",
    "bad",
    "warn",
  ] as const)
    for (const surface of ["bg", "panel"] as const)
      assert.ok(
        contrast(colors[key], colors[surface]) >= 4.2,
        `${key} on ${surface}: ${contrast(colors[key], colors[surface])}`,
      );
});

test("switching goes through every theme and returns to the first", () => {
  assert.equal(nextTheme("dark"), "light");
  assert.equal(nextTheme("light"), "monokai");
  assert.equal(nextTheme("monokai"), "dark");
});

test("a custom background moves the surfaces around it", () => {
  const { scheme, colors } = resolveTheme({
    theme: "dark",
    themeColors: { dark: { bg: "#211318" } },
  });
  assert.equal(scheme, "dark");
  assert.equal(colors.bg, "#211318");
  assert.equal(colors.bar, "#27191f");
  assert.equal(colors.fg, themes.dark.colors.fg);
});

test("a light background on a dark theme brings readable colors with it", () => {
  const { scheme, colors } = resolveTheme({
    theme: "monokai",
    themeColors: { monokai: { bg: "#fff8e7", string: "#aa5500" } },
  });
  assert.equal(scheme, "light");
  assert.equal(colors.fg, themes.light.colors.fg);
  assert.equal(colors.string, "#aa5500");
  assert.deepEqual(hardToRead(colors), []);
});

test("button labels stay readable on any accent", () => {
  for (const accent of [
    "#000000",
    "#ffffff",
    "#777777",
    "#ff0000",
    "#0000ff",
  ]) {
    const { colors } = resolveTheme({
      theme: "dark",
      themeColors: { dark: { accent } },
    });
    assert.ok(contrast(colors["on-solid"], colors.solid) >= 4, accent);
    assert.ok(contrast(colors["on-solid"], colors["solid-hover"]) >= 4, accent);
  }
});

test("accent text stays readable while buttons use the exact accent", () => {
  for (const [theme, accent] of [
    ["light", "#64e3af"],
    ["dark", "#101a40"],
  ] as const) {
    const { colors } = resolveTheme({
      theme,
      themeColors: { [theme]: { accent } },
    });
    assert.equal(colors.solid, accent);
    assert.ok(contrast(colors.accent, colors.bg) >= 4.5, theme);
  }
});

test("colors that disappear into the background are named", () => {
  const { colors } = resolveTheme({
    theme: "dark",
    themeColors: { dark: { comment: "#15171d" } },
  });
  assert.deepEqual(hardToRead(colors), ["Comments"]);
});

test("changing and resetting a color leaves the other themes alone", () => {
  const settings = {
    theme: "dark" as const,
    themeColors: { light: { accent: "#ff0000" } },
  };
  const themeColors = withColor(settings, "fg", "#ffffff");
  assert.deepEqual(themeColors, {
    light: { accent: "#ff0000" },
    dark: { fg: "#ffffff" },
  });
  assert.deepEqual(withColor({ ...settings, themeColors }, "fg"), {
    light: { accent: "#ff0000" },
    dark: {},
  });
});

test("saved settings from before or after this version still load", () => {
  assert.deepEqual(restoreTheme({ theme: "light" }), {
    theme: "light",
    themeColors: {},
  });
  assert.deepEqual(
    restoreTheme({
      theme: "unknown",
      themeColors: {
        dark: { bg: "#123456", fg: "red", accent: 4, other: "#ffffff" },
        light: null,
        unknown: { bg: "#ffffff" },
      },
    }),
    { theme: "dark", themeColors: { dark: { bg: "#123456" } } },
  );
});
