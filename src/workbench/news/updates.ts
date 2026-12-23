import type { ComponentType, ReactNode } from "react";
import { newestFirst, readFileName } from "./files";

// The updates shown under "What’s new", newest first.
//
// To announce something, add one file to entries/, named after the date, the
// time and the feature. Clover finds it by itself, so two pull requests that
// both announce something do not conflict. Write for the people who use Clover:
// name the feature, then say what they can do with it. Announce only what is in
// the published version.

export type Update = {
  title: string;
  // One or two sentences, also shown on the start page.
  text: string;
  // A few short points for the "What’s new" window.
  details: ReactNode[];
  // A small drawing made with <Banner>, unlike the ones of other updates.
  Banner: ComponentType;
  // Screenshots of 1200 × 750 pixels, saved as WebP beside the update. They are
  // only downloaded when someone scrolls to them.
  pictures?: { src: string; alt: string }[];
  link?: { label: string; url: string };
};

const files = import.meta.glob<Update>("./entries/*.tsx", {
  eager: true,
  import: "default",
});

export const updates = newestFirst(Object.keys(files)).map((path) => ({
  ...readFileName(path),
  ...files[path],
}));
