// What the loading screen needs to know before the app exists: the theme and
// the speed of animations. The real settings are in IndexedDB, which is too
// slow to ask at this point, so the app leaves this small copy behind. Losing
// it is harmless.
import { systemScheme } from "../systemScheme.ts";

const key = "clover-loading-look";

export type Look = {
  bg: string;
  fg: string;
  accent: string;
  // 0 stands still, 1 is the usual speed and 2 is twice as slow.
  motion: number;
};

// For a first visit, the colors of the default themes: Gray and Light.
export const defaultLooks = {
  dark: { bg: "#222222", fg: "#ebebeb", accent: "#2fdcaa", motion: 1 },
  light: { bg: "#fcfdfe", fg: "#0e111a", accent: "#00835d", motion: 1 },
} satisfies Record<string, Look>;

/** Reads a saved look, and replaces anything that is not usable. */
export function parseLook(text: string | null, defaultLook: Look): Look {
  let saved: Partial<Record<keyof Look, unknown>> | null = null;
  try {
    saved = JSON.parse(text ?? "null");
  } catch {}
  const color = (name: "bg" | "fg" | "accent") => {
    const value = saved?.[name];
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
      ? value
      : defaultLook[name];
  };
  const motion = saved?.motion;
  return {
    bg: color("bg"),
    fg: color("fg"),
    accent: color("accent"),
    motion:
      typeof motion === "number" && motion >= 0 && motion <= 10
        ? motion
        : defaultLook.motion,
  };
}

// Browsers that block storage throw here. They get the default look.
export function recallLook() {
  const defaultLook = defaultLooks[systemScheme()];
  try {
    return parseLook(localStorage.getItem(key), defaultLook);
  } catch {
    return defaultLook;
  }
}
export function rememberLook({ bg, fg, accent, motion }: Look) {
  try {
    localStorage.setItem(key, JSON.stringify({ bg, fg, accent, motion }));
  } catch {}
}
