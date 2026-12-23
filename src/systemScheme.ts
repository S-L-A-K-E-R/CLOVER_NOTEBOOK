import type { Scheme } from "./themes.ts";

/** Whether the computer is set to light or dark. The loading screen uses this
 * too, so it must stay free of the app's code. */
export const systemScheme = (): Scheme =>
  matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
