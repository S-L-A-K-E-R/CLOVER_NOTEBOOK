import type { ReactNode } from "react";
import {
  Blocks,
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

// Short guides to Clover itself, listed on the start page. They explain the
// tool, not the C language.

export type Guide = {
  id: string;
  title: string;
  summary: string;
  icon: LucideIcon;
  steps: ReactNode[];
  // A button that starts what the guide describes.
  action?: { label: string; do: (c: Commands) => void };
};

// Reads the key from the list of shortcuts, so a changed key changes here too.
const Key = ({ of }: { of: ShortcutName }) => <kbd>{shortcutKey(of)}</kbd>;

export const guides: Guide[] = [
  {
    id: "run",
    title: "Run a C program",
    summary: "Build, run and answer input",
    icon: Play,
    steps: [
      <>Create a C file. It opens with a small program that is ready to run.</>,
      <>
        Press <Key of="Run file or all cells" /> or the <b>Run</b> button. The
        first build downloads the compiler, about 29 MB. Later builds are much
        faster.
      </>,
      <>
        When the program asks for input, type it in the terminal and press{" "}
        <kbd>Enter</kbd>. <Key of="Stop" /> stops a program.
      </>,
      <>
        Errors appear at the end of the line they are about, and <b>Problems</b>{" "}
        lists them all.
      </>,
    ],
    action: { label: "New C file", do: (c) => c.create() },
  },
  {
    id: "notebook",
    title: "Work in a notebook",
    summary: "Mix C code, notes and plots",
    icon: BookOpen,
    steps: [
      <>
        Create a notebook and write C statements directly in a cell. You don’t
        need a <code>main</code> function.
      </>,
      <>
        <Key of="Run current cell" /> runs the cell.{" "}
        <Key of="Run and advance" /> runs it and moves to the next one.
      </>,
      <>
        Put functions and global types in a <b>Declarations</b> cell, and notes
        in a <b>Markdown</b> cell.
      </>,
      <>
        In <b>Free</b> mode, run cells in any order. In <b>Top to bottom</b>{" "}
        mode, every run starts fresh from the first cell. Choose the mode in the
        notebook toolbar.
      </>,
    ],
    action: { label: "New notebook", do: (c) => c.create("New notebook") },
  },
  {
    id: "project",
    title: "Build a larger project",
    summary: "Folders, headers and several C files",
    icon: FolderTree,
    steps: [
      <>
        Create folders in the Explorer, or type a path such as{" "}
        <code>src/list.c</code> when you name a new file.
      </>,
      <>
        Include your headers by path, such as{" "}
        <code>#include "../include/list.h"</code>.
      </>,
      <>
        Run the file that contains <code>main</code>. Clover finds the other C
        files it needs and names them in the terminal. <b>Choose C files</b>{" "}
        there lets you decide yourself.
      </>,
      <>
        Programs can read files from the workspace, for example with{" "}
        <code>fopen("data/input.txt", "r")</code>.
      </>,
    ],
    action: { label: "Compiler settings", do: (c) => c.showSettings(1) },
  },
  {
    id: "visual-editor",
    title: "Work with blocks",
    summary: "Go from source to a diagram and back",
    icon: Blocks,
    steps: [
      <>
        Choose <b>Code map</b> beside the tabs. Select a function to see its
        callers, the values they pass and the steps in its body.
      </>,
      <>
        Choose <b>Edit visually</b> to work on that function. For a blank board,
        check <b>Start with blocks in an empty file</b> when creating a file,
        then add <b>Main</b>.
      </>,
      <>
        Drag blocks onto the board or click to add them. Connect dots to supply
        values and arrows to change the order. Drag a title to move a block.
      </>,
      <>
        Choose <b>Review code</b> to compare the sources. <b>Apply to code</b>{" "}
        updates the file or cell and records the change in History.
      </>,
    ],
    action: { label: "New file", do: (c) => c.create() },
  },
  {
    id: "visualize",
    title: "See how your code runs",
    summary: "Visualizer, coverage and profiler",
    icon: Workflow,
    steps: [
      <>
        Open a C file or notebook, then open the <b>Run</b> menu.
      </>,
      <>
        <b>Visualize execution</b> records the program. Step forward and back to
        watch variables, arrays and function calls change.
      </>,
      <>
        <b>Run with coverage</b> colors the lines that ran and the ones that
        never did.
      </>,
      <>
        <b>Profile execution</b> shows how often each function was called and
        how long it took.
      </>,
    ],
  },
  {
    id: "libraries",
    title: "Use the included libraries",
    summary: "Charts, pictures, sound, SQLite and more",
    icon: Boxes,
    steps: [
      <>
        Open <b>Libraries</b> in the bar on the left. You can search by header,
        keyword or function name.
      </>,
      <>
        Insert a header into the open file or notebook. There is nothing to
        install.
      </>,
      <>
        Or open one of the example programs and press <b>Run</b>.
      </>,
    ],
    action: { label: "Open Libraries", do: (c) => c.showSide("Libraries") },
  },
  {
    id: "save",
    title: "Keep your work safe",
    summary: "Autosave, snapshots and backups",
    icon: ShieldCheck,
    steps: [
      <>
        Clover saves as you type, in this browser only. Your files are never
        sent anywhere, unless you turn on sync or commit to a repository.
      </>,
      <>
        To keep them in a private repository on your own GitHub account and open
        them on other devices, choose <b>File</b>, then <b>Sync with GitHub</b>.
      </>,
      <>
        Before a big change, choose <b>File</b>, then <b>Save snapshot</b>.{" "}
        <b>History</b> lists what you did to your files, and a click on a line
        goes back to it.
      </>,
      <>
        Clearing the site’s data in your browser also deletes your files, so
        download a backup from time to time with <b>Export workspace ZIP</b> in
        the <b>File</b> menu.
      </>,
      <>
        To open that backup, on this computer or another one, choose{" "}
        <b>Open files</b> and pick the ZIP.
      </>,
    ],
    action: { label: "Export workspace ZIP", do: (c) => c.exportWorkspace() },
  },
];
