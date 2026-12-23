/**
 * Adding ?loading to the address shows only the loading screen, not the app.
 * ?loading=meadow starts with that scene. Undefined means a normal visit.
 */
export const previewedScene = (search: string) =>
  new URLSearchParams(search).get("loading") ?? undefined;
