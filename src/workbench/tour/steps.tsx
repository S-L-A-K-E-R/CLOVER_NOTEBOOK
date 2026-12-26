import type { ReactNode } from "react";
import type { Side } from "../../ui/Sidebar";
import type { Panel } from "../../runtime/useRunner";
import { rich } from "../../i18n/rich";
import { msg } from "../../i18n/translate";
import { Key } from "../guides";

// The stops of the guided tour. They show where things are, not how to code.

export type TourStep = {
  id: string;
  title: string;
  text: () => ReactNode;
  // What to light up. Of each list, the first that is on screen, because some
  // parts have a smaller stand-in on narrow screens. Nothing: only the card.
  show: string[][];
  // The card stands beside it instead of below or above.
  beside?: boolean;
  // Opened for this stop, where the screen has room for it.
  side?: Side;
  panel?: Panel;
};

const railButton = (name: Side | "Settings") => [
  `.rail [data-place="${name}"]`,
];

export const tourSteps: TourStep[] = [
  {
    id: "files",
    title: msg("Your files"),
    text: () =>
      rich(
        "The <b>Explorer</b> lists your files. Click one to open it. You can also drop files from your computer anywhere on this page.",
      ),
    show: [railButton("Explorer"), [".sidebar"]],
    beside: true,
    side: "Explorer",
  },
  {
    id: "new",
    title: msg("Start something new"),
    text: () =>
      rich(
        "Create a C file, a C++ file or a notebook. A notebook keeps code, notes and results together.",
      ),
    show: [[".start-actions", ".add-tab"]],
  },
  {
    id: "run",
    title: msg("Run your code"),
    text: () =>
      rich(
        "This button or {key} builds and runs the open file. The arrow beside it has more ways to run. The first run takes longer, because it downloads the compiler.",
        { key: <Key of="Run file or all cells" /> },
      ),
    show: [[".top .run"]],
  },
  {
    id: "terminal",
    title: msg("See what happens"),
    text: () =>
      rich(
        "The <b>Terminal</b> shows what your program prints, and you type its input there. <b>Problems</b> lists errors and warnings.",
      ),
    show: [[".workbench .terminal", ".term-trigger"]],
    panel: "Terminal",
  },
  {
    id: "libraries",
    title: msg("Add libraries"),
    text: () =>
      rich(
        "Charts, games, sound, databases and more are ready to include. Each one comes with an example.",
      ),
    show: [railButton("Libraries"), [".sidebar"]],
    beside: true,
    side: "Libraries",
  },
  {
    id: "github",
    title: msg("Work with GitHub"),
    text: () =>
      rich(
        "Open your repositories, commit your changes and switch branches. This is optional: everything else works without an account.",
      ),
    show: [railButton("GitHub"), railButton("Commit")],
    beside: true,
  },
  {
    id: "saved",
    title: msg("Your work is saved"),
    text: () =>
      rich(
        "Every change is saved automatically, but only in this browser. Download your files or sync with GitHub to have a copy elsewhere.",
      ),
    show: [[".tabline .saved"]],
  },
  {
    id: "search",
    title: msg("Find anything"),
    text: () =>
      rich("Search for any file or command here, or press {key}.", {
        key: <Key of="Command palette" />,
      }),
    show: [[".top .quick", ".top .mini-search"]],
  },
  {
    id: "settings",
    title: msg("Make it yours"),
    text: () =>
      rich(
        "Themes, fonts, languages and the versions of C and C++ are in <b>Settings</b>. This tour is there too, and on the start page.",
      ),
    show: [railButton("Settings")],
    beside: true,
  },
  {
    id: "end",
    title: msg("You’re ready"),
    text: () =>
      rich(
        "Start with your own code, or open a small example to run and change:",
      ),
    show: [],
  },
];
