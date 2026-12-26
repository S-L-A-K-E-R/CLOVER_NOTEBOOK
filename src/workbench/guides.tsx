import type { ReactNode } from "react";
import {
  BookOpen,
  Boxes,
  FolderTree,
  Play,
  ShieldCheck,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { shortcutKey, type ShortcutName } from "./shortcuts";
import type { Commands } from "./types";
import { keyHint } from "../ui/common";
import { rich } from "../i18n/rich";
import { msg, t } from "../i18n/translate";

// Short guides to Clover itself, listed on the start page. They explain the
// tool, not the C language.

export type Guide = {
  id: string;
  title: string;
  summary: string;
  icon: LucideIcon;
  // A function, because the language can change after this loads.
  steps: () => ReactNode[];
  // A button that starts what the guide describes.
  action?: { label: string; do: (c: Commands) => void };
};

// Reads the key from the list of shortcuts, so a changed key changes here too.
export const Key = ({ of }: { of: ShortcutName }) => keyHint(t(shortcutKey(of)));

export const guides: Guide[] = [
  {
    id: "run",
    title: msg("Run a program"),
    summary: msg("Build, run and answer input"),
    icon: Play,
    steps: () => [
      <>
        {rich(
          "Create a C or C++ file. It opens with a small program that is ready to run. Its name decides the language: <code>.c</code> is C and <code>.cpp</code> is C++.",
        )}
      </>,
      <>
        {rich(
          "Press {key} or the <b>Run</b> button. The first build downloads the compiler, about 29 MB. Later builds are much faster.",
          { key: <Key of="Run file or all cells" /> },
        )}
      </>,
      <>
        {rich(
          "When the program asks for input, type it in the terminal and press <kbd>Enter</kbd>. {key} stops a program.",
          { key: <Key of="Stop" /> },
        )}
      </>,
      <>
        {rich(
          "Errors appear at the end of the line they are about, and <b>Problems</b> lists them all.",
        )}
      </>,
    ],
    action: { label: msg("New C file"), do: (c) => c.create() },
  },
  {
    id: "notebook",
    title: msg("Work in a notebook"),
    summary: msg("Mix code, notes and plots"),
    icon: BookOpen,
    steps: () => [
      <>
        {rich(
          "Create a notebook, choose C or C++ in its toolbar and write statements directly in a cell. You don’t need a <code>main</code> function.",
        )}
      </>,
      <>
        {rich(
          "{runKey} runs the cell. {nextKey} runs it and moves to the next one.",
          {
            runKey: <Key of="Run current cell" />,
            nextKey: <Key of="Run and advance" />,
          },
        )}
      </>,
      <>
        {rich(
          "Put functions and global types in a <b>Declarations</b> cell, and notes in a <b>Markdown</b> cell.",
        )}
      </>,
      <>
        {rich(
          "In <b>Free</b> mode, run cells in any order. In <b>Top to bottom</b> mode, every run starts fresh from the first cell. Choose the mode in the notebook toolbar.",
        )}
      </>,
    ],
    action: { label: msg("New notebook"), do: (c) => c.create("New notebook") },
  },
  {
    id: "project",
    title: msg("Build a larger project"),
    summary: msg("Folders, headers and several source files"),
    icon: FolderTree,
    steps: () => [
      <>
        {rich(
          "Create folders in the Explorer, or type a path such as <code>src/list.c</code> when you name a new file.",
        )}
      </>,
      <>
        {rich(
          'Include your headers by path, such as <code>#include "../include/list.h"</code>.',
        )}
      </>,
      <>
        {rich(
          "Run the file that contains <code>main</code>. Clover finds the other source files it needs and names them in the terminal. <b>Choose source files</b> there lets you decide yourself.",
        )}
      </>,
      <>
        {rich(
          'Programs can read files from the workspace, for example with <code>fopen("data/input.txt", "r")</code>.',
        )}
      </>,
    ],
    action: { label: msg("Compiler settings"), do: (c) => c.showSettings(1) },
  },
  {
    id: "visualize",
    title: msg("See how your code runs"),
    summary: msg("Visualizer, coverage and profiler"),
    icon: Workflow,
    steps: () => [
      <>
        {rich(
          "Open a C or C++ file, or a notebook, then open the <b>Run</b> menu.",
        )}
      </>,
      <>
        {rich(
          "<b>Visualize execution</b> records the program. Step forward and back to watch variables, arrays and function calls change.",
        )}
      </>,
      <>
        {rich(
          "<b>Run with checks</b>, also the shield beside Run, stops at the first mistake with memory or numbers and shows its line.",
        )}
      </>,
      <>
        {rich(
          "<b>Run with coverage</b> colors the lines that ran and the ones that never did.",
        )}
      </>,
      <>
        {rich(
          "<b>Profile execution</b> shows how often each function was called and how long it took.",
        )}
      </>,
    ],
  },
  {
    id: "libraries",
    title: msg("Use the included libraries"),
    summary: msg("Charts, pictures, sound, SQLite and more"),
    icon: Boxes,
    steps: () => [
      <>
        {rich(
          "Open <b>Libraries</b> in the bar on the left. You can search by header, keyword or function name.",
        )}
      </>,
      <>
        {t(
          "Insert a header into the open file or notebook. There is nothing to install.",
        )}
      </>,
      <>
        {rich(
          "To add a library of your own, press <b>+</b> beside <b>Your libraries</b>. Choose a folder, a ZIP or a GitHub repository.",
        )}
      </>,
    ],
    action: {
      label: msg("Open Libraries"),
      do: (c) => c.showSide("Libraries"),
    },
  },
  {
    id: "save",
    title: msg("Keep your work safe"),
    summary: msg("Autosave, snapshots and backups"),
    icon: ShieldCheck,
    steps: () => [
      <>
        {t(
          "Clover saves as you type, in this browser only. Your files are never sent anywhere, unless you turn on sync or commit to a repository.",
        )}
      </>,
      <>
        {rich(
          "To keep them in a private repository on your own GitHub account and open them on other devices, choose <b>File</b>, then <b>Sync with GitHub</b>.",
        )}
      </>,
      <>
        {rich(
          "Before a big change, choose <b>File</b>, then <b>Save snapshot</b>. <b>History</b> lists what you did to your files, and a click on a line goes back to it.",
        )}
      </>,
      <>
        {rich(
          "Clearing the site’s data in your browser also deletes your files, so download a backup from time to time with <b>Export workspace ZIP</b> in the <b>File</b> menu.",
        )}
      </>,
      <>
        {rich(
          "To open that backup, on this computer or another one, choose <b>Open files</b> and pick the ZIP.",
        )}
      </>,
    ],
    action: {
      label: msg("Export workspace ZIP"),
      do: (c) => c.exportWorkspace(),
    },
  },
];
