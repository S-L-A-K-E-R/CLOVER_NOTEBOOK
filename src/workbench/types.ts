import type { Go } from "../runtime/debugger/protocol";
import type { ReactNode } from "react";
import type { EditorView } from "@codemirror/view";
import type { RenamePlan, Target } from "../editor/symbols";
import type { ImportBatch } from "../imports";
import type { Language } from "../language";
import type { RepositoryLink } from "../links/link";
import type { Doc, Settings, Workspace } from "../model";
import type { TutorialKind } from "../tutorial/tutorial";
import type { Location, Side } from "../ui/Sidebar";
import type { UserLibrary } from "../userLibraries/library";
import type { Panel, WantedRun } from "../runtime/useRunner";
import type { ZoomChange } from "../zoom";
import { msg } from "../i18n/translate.ts";

export type Action = {
  label: string;
  key?: string;
  do: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  checked?: boolean;
  // Leaves the menu open, so it can be switched back with another click.
  keepOpen?: boolean;
  divider?: boolean;
  year?: number;
  // Drawn as the zoom row instead of a button.
  zoomRow?: boolean;
  // Drawn instead of a button, for controls that keep the menu open.
  content?: ReactNode;
};
export type MenuName = "File" | "Edit" | "View" | "Run" | "Help";
export const menuNames: Record<MenuName, string> = {
  File: msg("File"),
  Edit: msg("Edit||menu"),
  View: msg("View||menu"),
  Run: msg("Run"),
  Help: msg("Help"),
};
export type Menus = Record<MenuName, Action[]>;
// Buttons elsewhere that open one of these menus. They have their own id, so
// that only the button that was clicked lights up.
export const menuButtons: Record<string, MenuName> = {
  "file-actions": "File",
  "run-options": "Run",
};

export type NamePurpose =
  | "New file"
  | "New C++ file"
  | "New notebook"
  | "New folder"
  | "New workspace"
  | "Rename file"
  | "Rename folder"
  | "Rename workspace";
// What an Explorer action applies to: files, or one folder with its contents.
export type Entry = { files: Doc[] } | { folder: string };

// Each dialog carries the data it needs, so closing it leaves nothing behind.
export type Dialog =
  | {
      type:
        | "about"
        | "add-key"
        | "clear"
        | "execution"
        | "keys"
        | "new-branch"
        | "new-repository"
        | "palette"
        | "pin-terminal"
        | "project"
        | "storage"
        | "sync"
        | "tour"
        | "workspaces";
    }
  | { type: "guide"; id: string }
  // While a repository from a link downloads.
  | { type: "open-link"; link: RepositoryLink }
  // About code from a link. `run` is what the user wanted to run, if anything.
  | { type: "trust"; run?: WantedRun }
  // Starts at the update with this id, or at the newest one.
  | { type: "news"; id?: string }
  | { type: "settings"; tab: number }
  // The choice of C or C++ and its strictness, for the first file someone makes.
  | { type: "setup"; language: Language }
  | {
      type: "name";
      purpose: NamePurpose;
      name: string;
      target?: Doc;
      // Where a new item goes, or the folder being renamed.
      folder?: string;
    }
  // With the folder to start from, if the user chose one already.
  | { type: "move"; entry: Entry; to?: string }
  | { type: "delete"; files: Doc[]; folder?: string }
  | { type: "import"; batch: ImportBatch }
  | { type: "library-check"; language: Language; header?: string }
  | { type: "deleted-file"; file: Doc }
  // With a library: gets its latest version.
  | { type: "add-library"; update?: UserLibrary }
  | { type: "remove-library"; library: UserLibrary }
  | { type: "remove-repository"; workspace: Workspace }
  // Starts with these files, or with all of the workspace.
  | { type: "print"; files: Doc[] }
  | { type: "switch-branch"; branch: string }
  | { type: "references"; files: Doc[]; target: Target }
  | { type: "rename-symbol"; plan: RenamePlan };

// What menus, shortcuts and toolbar buttons can ask the workbench to do.
export type Commands = {
  create: (purpose?: NamePurpose, target?: Doc, folder?: string) => void;
  // Opens a tutorial as a file, or returns to the one in the workspace.
  openTutorial: (kind: TutorialKind) => void;
  // Shows where everything is.
  startTour: () => void;
  pickFiles: () => void;
  open: (location: Location, docs?: Doc[]) => void;
  closeTabs: (files: Doc[]) => void;
  // Before the tab with this id, or last when it is null.
  moveTabs: (files: Doc[], before: string | null) => void;
  duplicate: (files: Doc[]) => void;
  copyFiles: (files: Doc[]) => void;
  pasteFiles: (folder?: string) => void;
  requestDelete: (files: Doc[]) => void;
  renameFolder: (folder: string) => void;
  copyFolder: (folder: string) => void;
  duplicateFolder: (folder: string) => void;
  downloadFolder: (folder: string) => void;
  requestDeleteFolder: (folder: string) => void;
  copyPath: (path: string) => void;
  // Copies a link that opens this file, or the repository, in Clover. Missing
  // where others could not open it.
  copyLink: (workspace?: Workspace, file?: Doc) => (() => void) | undefined;
  // Opens or closes every folder in the Explorer.
  setAllFolders: (expand: boolean) => void;
  snapshot: (files: Doc[]) => void;
  exportFile: () => void;
  exportWorkspace: () => void;
  downloadFiles: (files: Doc[]) => void;
  // Opens the print window for these files, or for the active one.
  print: (files?: Doc[]) => void;
  printFolder: (folder: string) => void;
  // For a Markdown file, as the preview shows it.
  downloadWebPage: (file: Doc) => void;

  editAction: (run: (view: EditorView) => boolean) => () => void;
  searchEditor: (view: EditorView) => boolean;
  renameSymbol: () => void;
  goToDefinition: () => void;
  findReferences: () => void;
  format: () => void;

  run: () => void;
  runCurrent: () => void;
  // Starts the debugger, or does nothing while a program runs.
  debug: () => void;
  // Missing unless a program is stopped in it.
  step?: (go: Go) => void;
  toggleBreakpoint: () => void;
  stop: () => void;

  showDialog: (dialog: Dialog) => void;
  showSettings: (tab?: number) => void;
  showSide: (side: Side) => void;
  // Shows it, or closes it if it is on show already.
  toggleSide: (side: Side) => void;
  showRepositories: () => void;
  searchWorkspace: () => void;
  toggleSidebar: () => void;
  // Without a name: closes whichever is open, or opens the terminal.
  togglePanel: (panel?: Panel) => void;
  showPanel: (panel: Panel) => void;
  // Missing where the browser cannot give the terminal its own window.
  detachTerminal?: () => void;
  // The same window, kept above all others. Missing where it cannot be.
  pinTerminal?: () => void;
  toggleFocus: () => void;
  changeSettings: (patch: Partial<Settings>) => void;
  zoom: (change: ZoomChange) => void;
};
