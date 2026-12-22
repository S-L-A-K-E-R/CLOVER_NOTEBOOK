import type { ReactNode } from "react";
import type { EditorView } from "@codemirror/view";
import type { Binding, prepareRename } from "../editor/symbols";
import type { ImportBatch } from "../imports";
import type { Doc, Settings } from "../model";
import type { Location, Side } from "../ui/Sidebar";
import type { ZoomChange } from "../zoom";

export type Action = {
  label: string;
  key?: string;
  do: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  checked?: boolean;
  divider?: boolean;
  comingSoon?: boolean;
  year?: number;
  // Drawn as the zoom row instead of a button.
  zoomRow?: boolean;
};
export type MenuName = "File" | "Edit" | "View" | "Run" | "Help";
export type Menus = Record<MenuName, Action[]>;

export type NamePurpose =
  "New file" | "New notebook" | "Rename file" | "Rename workspace";

// Each dialog carries the data it needs, so closing it leaves nothing behind.
export type Dialog =
  | {
      type: "about" | "clear" | "execution" | "keys" | "palette" | "workspaces";
    }
  | { type: "settings"; tab: number }
  | { type: "name"; purpose: NamePurpose; name: string; target?: Doc }
  | { type: "delete"; files: Doc[] }
  | { type: "import"; batch: ImportBatch }
  | { type: "references"; doc: Doc; target: Binding }
  | { type: "rename-symbol"; plan: ReturnType<typeof prepareRename> };

// What menus, shortcuts and toolbar buttons can ask the workbench to do.
export type Commands = {
  create: (purpose?: NamePurpose, target?: Doc) => void;
  pickFiles: () => void;
  open: (location: Location, docs?: Doc[]) => void;
  closeTabs: (files: Doc[]) => void;
  duplicate: (files: Doc[]) => void;
  copyFiles: (files: Doc[]) => void;
  pasteFiles: () => void;
  requestDelete: (files: Doc[]) => void;
  snapshot: (files: Doc[]) => void;
  exportFile: () => void;
  exportZip: (files: Doc[], name: string) => void;
  downloadFiles: (files: Doc[]) => void;

  editAction: (run: (view: EditorView) => boolean) => () => void;
  searchEditor: (view: EditorView) => boolean;
  renameSymbol: () => void;
  goToDefinition: () => void;
  findReferences: () => void;
  format: () => void;

  run: () => void;
  runCurrent: () => void;
  stop: () => void;

  showDialog: (dialog: Dialog) => void;
  showSettings: (tab?: number) => void;
  showSide: (side: Side) => void;
  searchWorkspace: () => void;
  toggleSidebar: () => void;
  togglePanel: () => void;
  toggleFocus: () => void;
  changeSettings: (patch: Partial<Settings>) => void;
  zoom: (change: ZoomChange) => void;
};
