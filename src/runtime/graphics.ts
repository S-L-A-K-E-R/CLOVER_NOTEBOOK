// Shared by the Graphics panel, which draws text, and the worker, which
// measures it.
export const textFont = (size: number) =>
  "bold " + Math.max(1, Math.min(500, size)) + "px sans-serif";
