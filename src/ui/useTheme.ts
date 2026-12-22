import { createContext, useLayoutEffect, useMemo } from "react";
import { resolveTheme, type ThemeSettings } from "../theme";
import { themes, type Palette } from "../themes";

// For drawing on a canvas, which cannot use CSS variables.
export const ThemePalette = createContext<Palette>(themes.dark.colors);

export function useTheme({ theme, themeColors }: ThemeSettings) {
  const resolved = useMemo(
    () => resolveTheme({ theme, themeColors }),
    [theme, themeColors],
  );
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = resolved.scheme;
    root.dataset.scheme = resolved.scheme;
    for (const [name, value] of Object.entries(resolved.colors))
      root.style.setProperty("--" + name, value);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", resolved.colors.bar);
  }, [theme, resolved]);
  return resolved.colors;
}
