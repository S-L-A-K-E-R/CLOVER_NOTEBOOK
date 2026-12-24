import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseTheme,
  contrast,
  defaultTheme,
  hardToRead,
  mix,
  resolveTheme,
  restoreTheme,
  withColor,
} from "../src/theme.ts";
import {
  changeColors,
  taskColors,
  themeIds,
  themes,
  tutorialColors,
  type ThemeId,
} from "../src/themes.ts";

test("every built-in theme keeps text readable on its background", () => {
  for (const id of themeIds) {
    const { colors } = resolveTheme({ theme: id, themeColors: {} });
    assert.deepEqual(colors, themes[id].colors);
    assert.deepEqual(hardToRead(colors), []);
    assert.ok(contrast(colors["on-solid"], colors.solid) >= 4.5, id);
  }
});

test("text is readable on every surface it is used on", () => {
  for (const id of themeIds) {
    const { colors } = themes[id];
    for (const key of [
      "fg",
      "soft",
      "muted",
      "accent",
      "code",
      "punct",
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
      for (const surface of ["bg", "panel"] as const) {
        const ratio = contrast(colors[key], colors[surface]);
        // Comments are meant to stand back a little.
        const least = key === "comment" ? 3.9 : 4.2;
        assert.ok(ratio >= least, `${id}: ${key} on ${surface}: ${ratio}`);
      }
  }
});

test("TODO, FIXME and BUG are readable in every theme", () => {
  for (const id of themeIds) {
    const { colors, scheme } = themes[id];
    for (const [name, color] of Object.entries(taskColors[scheme]))
      for (const surface of ["bg", "side", "cell", "panel"] as const) {
        const ratio = contrast(color, colors[surface]);
        assert.ok(ratio >= 4.2, `${id}: ${name} on ${surface}: ${ratio}`);
        // The editor writes the word on a 30% tint of its color.
        const tint = mix(colors[surface], color, 0.3);
        const word = contrast(colors.fg, tint);
        assert.ok(word >= 4.2, `${id}: text on ${name}, ${surface}: ${word}`);
      }
  }
});

test("the blue of tutorials is readable in every theme", () => {
  for (const id of themeIds) {
    const { colors, scheme } = themes[id];
    const blue = tutorialColors[scheme];
    for (const surface of ["bg", "panel"] as const) {
      const ratio = contrast(blue.tutorial, colors[surface]);
      assert.ok(ratio >= 4.5, `${id}: tutorial on ${surface}: ${ratio}`);
    }
    for (const button of [blue.tutorial, blue["tutorial-hover"]])
      assert.ok(contrast(blue["on-tutorial"], button) >= 4.5, id);
  }
});

test("code stays readable on the colors of a change", () => {
  for (const id of themeIds) {
    const { colors, scheme } = themes[id];
    for (const [name, color] of Object.entries(changeColors[scheme])) {
      const mark = contrast(color, colors.side);
      assert.ok(mark >= 3, `${id}: ${name} on side: ${mark}`);
      // The words that changed get a second tint.
      const line = mix(colors.bg, color, 0.11);
      const word = contrast(colors.code, mix(line, color, 0.11));
      assert.ok(word >= 3.9, `${id}: code on ${name}: ${word}`);
    }
  }
});

test("each theme is as light or dark as it says", () => {
  for (const id of themeIds) {
    const { bg } = themes[id].colors;
    const dark = contrast(bg, "#ffffff") > contrast(bg, "#000000");
    assert.equal(themes[id].scheme, dark ? "dark" : "light", id);
  }
});

test("Gray is dark without being black, and has no tint", () => {
  const { colors } = themes.gray;
  for (const key of [
    "bg",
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
    "select",
    "fg",
    "soft",
    "muted",
    "dull",
    "hint",
  ] as const)
    assert.match(colors[key], /^#(..)\1\1$/, key);
  assert.ok(contrast(colors.bg, "#000000") > 1.25);
  assert.ok(contrast(colors.bg, "#ffffff") > 15);
  assert.ok(contrast(colors.bg, themes.dark.colors.bg) > 1.15);
});

test("the theme button goes back and forth between two favorites", () => {
  let settings = restoreTheme({ theme: "dark" }, "light");
  const choose = (id: ThemeId) => {
    settings = { ...settings, ...chooseTheme(settings, id) };
  };
  const toggle = () => choose(settings.otherTheme);
  choose("nord");
  choose("gray");
  toggle();
  assert.equal(settings.theme, "light");
  choose("solarized-light");
  toggle();
  assert.equal(settings.theme, "gray");
  toggle();
  assert.equal(settings.theme, "solarized-light");
});

test("a custom background moves the surfaces around it", () => {
  const { scheme, colors } = resolveTheme({
    theme: "dark",
    themeColors: { dark: { bg: "#211318" } },
  });
  assert.equal(scheme, "dark");
  assert.equal(colors.bg, "#211318");
  assert.equal(colors.bar, "#261920");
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
  assert.deepEqual(restoreTheme({ theme: "light" }, "light"), {
    theme: "light",
    otherTheme: "dark",
    themeColors: {},
    themeFromSystem: false,
  });
  // The button must always have a theme of the other kind to switch to.
  assert.equal(
    restoreTheme({ theme: "gray", otherTheme: "nord" }, "light").otherTheme,
    "light",
  );
  assert.equal(
    restoreTheme({ theme: "gray", otherTheme: "solarized-light" }, "light")
      .otherTheme,
    "solarized-light",
  );
  assert.deepEqual(
    restoreTheme(
      {
        theme: "unknown",
        themeColors: {
          dark: { bg: "#123456", fg: "red", accent: 4, other: "#ffffff" },
          light: null,
          unknown: { bg: "#ffffff" },
        },
      },
      "light",
    ),
    {
      theme: "dark",
      otherTheme: "light",
      themeColors: { dark: { bg: "#123456" } },
      themeFromSystem: false,
    },
  );
});

test("the theme fits the computer until someone chooses one", () => {
  const first = defaultTheme("dark");
  assert.equal(first.theme, "gray");
  assert.equal(first.otherTheme, "light");
  // Saving the default does not make it a choice.
  const later = restoreTheme(first, "light");
  assert.equal(later.theme, "light");
  assert.equal(later.otherTheme, "gray");
  // Choosing the theme that is already there is a choice too.
  const chosen = { ...later, ...chooseTheme(later, "light") };
  assert.equal(restoreTheme(chosen, "dark").theme, "light");
});
