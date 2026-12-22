import { ImportPreview } from "./ui/ImportPreview";
import {
  readImport,
  importPlan,
  type ImportBatch,
  type Destination,
} from "./imports";
import { NavigationRail } from "./ui/NavigationRail";
import { Variables } from "./ui/Variables";
import { definition } from "./editor/definition";
import { indexSymbols, prepareRename, type Binding } from "./editor/symbols";
import { codeActions } from "./ui/codeMenu";
import { RenameSymbol, SymbolSites } from "./ui/RenameSymbol";
import { listenForHints } from "./editor/hints";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Search,
  PanelLeft,
  SquareTerminal,
  Play,
  Workflow,
  Square,
  ChevronDown,
  Plus,
  X,
  Download,
  Copy,
  CopyPlus,
  ClipboardPaste,
  Pencil,
  Camera,
  Trash2,
  Check,
  Command as CommandIcon,
  LoaderCircle,
  CloudCheck,
  TriangleAlert,
  CircleX,
  FilePlus2,
  BookOpen,
  FolderOpen,
  PanelBottom,
  Maximize,
  Minimize,
  MoreHorizontal,
  SlidersHorizontal,
  Hash,
} from "lucide-react";
import "./ui/focus.css";
import { redo, undo, toggleComment } from "@codemirror/commands";
import { gotoLine } from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import {
  cell,
  availableStandard,
  comingSoon,
  standards,
  standardYears,
  newDoc,
  serialize,
  unique,
  validName,
  type Cell,
  type Doc,
  type Kind,
  type Settings,
  type Workspace,
} from "./model";
import {
  backup,
  historyLimit,
  persist,
  StorageConflict,
  type Project,
  type Saved,
} from "./storage";
import { useRunner } from "./runtime/useRunner";
import { err } from "./runtime/protocol";
import { download, FileIcon, IconButton, Modal, TextOnly } from "./ui/common";
import { Editor, jump, type EditorProps } from "./ui/Editor";
import { useSearchShortcuts } from "./ui/useSearchShortcuts";
import { Notebook, ExecutionModeDialog } from "./ui/Notebook";
import { Terminal } from "./ui/Terminal";
import { Extensions } from "./ui/Extensions";
import type { Extension } from "./extensions/host";
import { Preferences } from "./ui/Preferences";
import {
  Sidebar,
  useFileSelection,
  type Location,
  type Side,
} from "./ui/Sidebar";
import { included, includeLine } from "./catalog";
import { editedCells, type Problem } from "./notebook";

type Action = {
  label: string;
  key?: string;
  do: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  checked?: boolean;
  divider?: boolean;
  comingSoon?: boolean;
  year?: number;
};
type Menu = {
  id: string;
  items: Action[];
  left: number;
  top: number;
  view?: EditorView;
};
type Dialog =
  | "rename-symbol"
  | "references"
  | "name"
  | "import"
  | "workspaces"
  | "delete"
  | "palette"
  | "keys"
  | "settings"
  | "about"
  | "clear"
  | "execution";
const emptyProblems: Problem[] = [];
const helpKeys = [
  ["Run file or all cells", "F5"],
  ["Run current cell", "Ctrl + Enter"],
  ["Run and advance", "Shift + Enter"],
  ["Stop", "Shift + F5"],
  ["Command palette", "Ctrl + K"],
  ["New file", "Ctrl + Alt + N"],
  ["Open files", "Ctrl + O"],
  ["Explorer · Select all / clear", "Ctrl + A / Esc"],
  ["Explorer · Copy / paste files", "Ctrl + C / V"],
  ["Explorer · Duplicate selected", "Ctrl + D"],
  ["Explorer · Download selected", "Ctrl + Shift + S"],
  ["Explorer · Delete selected", "Delete"],
  ["Highlight autosave status", "Ctrl + S"],
  ["Download active file", "Ctrl + Shift + S"],
  ["Toggle terminal", "Ctrl + `"],
  ["Toggle sidebar", "Ctrl + B"],
  ["Find and replace", "Ctrl + F"],
  ["Search workspace", "Ctrl + Shift + F"],
  ["Go to definition", "F12 / Ctrl + click"],
  ["Rename symbol", "F2"],
  ["Find references", "Shift + F12"],
  ["Code menu", "Shift + F10"],
  ["Go to line", "Ctrl + G"],
  ["Toggle comment", "Ctrl + /"],
  ["Format C", "Alt + Shift + F"],
  ["Complete", "Ctrl + Space"],
  ["Parameter hints · hover or place caret inside a call", "Hold Alt"],
  ["Show function parameters", "Ctrl + Shift + Space"],
  ["Settings", "Ctrl + ,"],
];
function insertFile(w: Workspace, f: Doc): Workspace {
  return {
    ...w,
    files: [...w.files, f],
    tabs: [...w.tabs, f.id],
    active: f.id,
  };
}
function useNarrow() {
  const [n, set] = useState(innerWidth <= 800);
  useEffect(() => {
    const resize = () => set(innerWidth <= 800);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return n;
}
export default function App({
  initial,
  writable,
}: {
  initial: Saved;
  writable: boolean;
}) {
  // Remount the runner, editors and extension host as one boundary. No
  // worker messages, undo stacks or captured values cross workspaces.
  const [current, activate] = useState({ data: initial, epoch: 0 });
  return (
    <Workbench
      key={current.epoch}
      initial={current.data}
      writable={writable}
      switched={current.epoch > 0}
      activate={(data) => activate({ data, epoch: current.epoch + 1 })}
    />
  );
}
function Workbench({
  initial,
  writable,
  switched,
  activate,
}: {
  initial: Saved;
  writable: boolean;
  switched: boolean;
  activate: (next: Saved) => void;
}) {
  const others = initial.others ?? [];
  const narrow = useNarrow();
  const [w, set] = useState(initial.workspace),
    [s, settings] = useState(initial.settings),
    [versions, history] = useState(initial.versions);
  const file = w.files.find((f) => f.id === w.active);
  const liveWorkspace = useRef(w);
  liveWorkspace.current = w;
  useEffect(
    () => listenForHints(() => liveWorkspace.current, s.parameterHelp),
    [s.parameterHelp],
  );
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [side, sidebar] = useState<Side | null>(narrow ? null : "Explorer");
  useEffect(() => {
    if (narrow) sidebar(null);
  }, [narrow]);
  const [saved, save] = useState(
    writable ? "Saved locally" : "Storage unavailable",
  );
  const saveStatus = useRef<HTMLSpanElement>(null);
  const recentSaves = useRef<number[]>([]);
  const remindAfter = useRef(0);
  const [saveTip, showSaveTip] = useState(false);
  useEffect(() => {
    if (!saveTip) return;
    if (saved !== "Saved locally") {
      showSaveTip(false);
      return;
    }
    const timer = window.setTimeout(() => showSaveTip(false), 3500);
    return () => clearTimeout(timer);
  }, [saveTip, saved]);
  const [selected, select] = useState(""),
    [pos, position] = useState([1, 1]);
  const [menu, pop] = useState<Menu | null>(null),
    [dialog, modal] = useState<Dialog | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const selection = useFileSelection(w);
  const [clipboard, setClipboard] = useState<Doc[]>([]);
  const [deleting, setDeleting] = useState<Doc[]>([]);
  const [target, choose] = useState<Doc>(),
    [purpose, mode] = useState("New file"),
    [name, rename] = useState(""),
    [error, invalid] = useState("");
  const [notice, toast] = useState(""),
    [tab, settingsTab] = useState(0),
    [dragging, drop] = useState(false);
  const editors = useRef(new Map<string, EditorView>()),
    filePicker = useRef<HTMLInputElement>(null),
    timer = useRef(0);
  const revealCell = useRef<(id: string) => void>(() => {});
  const add = useRef<(kind: Kind) => void>(() => {});
  const notify = (text: string) => {
    clearTimeout(timer.current);
    toast(text);
    timer.current = window.setTimeout(() => toast(""), 3600);
  };
  const r = useRunner(w, set, s, notify);
  const primary = file?.cells ? "Run All" : "Run";
  const ordered = file?.executionMode === "top-to-bottom";
  const canRun = !!(file?.cells || file?.name.endsWith(".c"));
  const [batch, preview] = useState<ImportBatch>();
  const importing = useRef(false);
  const [stored, setStored] = useState(switched ? undefined : initial);
  const dirty =
    stored?.workspace !== w ||
    stored.settings !== s ||
    stored.versions !== versions;
  const change = (patch: Partial<Settings>) => {
    if (patch.standard !== undefined && !availableStandard(patch.standard))
      return;
    settings((prev) => ({ ...prev, ...patch }));
  };
  const close = () => {
    if (dialog === "rename-symbol") planRename(undefined);
    if (dialog === "references") showReferences(undefined);
    if (dialog === "import") preview(undefined);
    if (dialog === "delete") setDeleting([]);
    modal(null);
    pop(null);
    invalid("");
  };
  const prefs = (index = 0) => {
    settingsTab(index);
    modal("settings");
  };
  const sideToggle = (item: Side) => sidebar(side === item ? null : item);
  const panelToggle = () => r.setPanel(r.panel ? null : "Terminal");
  const [focused, setFocused] = useState(false);
  const hasCode = file?.cells
    ? file.cells.some((c) => c.kind !== "markdown")
    : !!file;
  // Reveal run results, interactive input, and any newly opened file.
  useLayoutEffect(() => {
    setFocused(false);
  }, [w.active, r.busy, side, r.panel]);
  function toggleFocus() {
    setFocused(!focused);
    requestAnimationFrame(() => {
      const current = currentEditor();
      const view = current?.dom.getClientRects().length
        ? current
        : [...editors.current.values()].find(
            (v) => v.dom.getClientRects().length,
          );
      view?.focus();
    });
  }
  const currentId = () =>
    file?.cells?.find((c) => c.id === selected)?.id ??
    file?.cells?.find((c) => c.kind !== "markdown")?.id ??
    file?.id ??
    "";
  const [renamePlan, planRename] = useState<ReturnType<typeof prepareRename>>();
  const [references, showReferences] = useState<{
    doc: Doc;
    target: Binding;
  }>();
  const currentEditor = () => editors.current.get(currentId());
  const { searchWorkspace, searchEditor } = useSearchShortcuts(
    side,
    sidebar,
    currentEditor,
    !!dialog,
  );
  function goToDefinition(
    id = currentId(),
    pos = editors.current.get(id)?.state.selection.main.head,
  ) {
    if (
      !file ||
      pos === undefined ||
      file.cells?.find((c) => c.id === id)?.kind === "markdown" ||
      (!file.cells && !/\.[ch]$/.test(file.name))
    )
      return notify("Select a C symbol first.");
    try {
      const match = definition(file, id, pos, w.files);
      if (!match) return notify("No workspace definition found here.");
      open(match);
    } catch (error) {
      notify(err(error));
    }
  }
  function findReferences(
    id = currentId(),
    offset = editors.current.get(id)?.state.selection.main.head,
  ) {
    if (
      !file ||
      offset === undefined ||
      file.cells?.find((c) => c.id === id)?.kind === "markdown" ||
      (!file.cells && !/\.[ch]$/.test(file.name))
    )
      return notify("Select a C symbol first.");
    try {
      const target = indexSymbols(file).at(id, offset);
      if (!target) return notify("No declaration found in this document.");
      showReferences({ doc: file, target });
      modal("references");
    } catch (error) {
      notify(err(error));
    }
  }
  function renameSymbol(
    id = currentId(),
    offset = editors.current.get(id)?.state.selection.main.head,
  ) {
    if (
      offset === undefined ||
      !file ||
      file.cells?.find((c) => c.id === id)?.kind === "markdown" ||
      (!file.cells && !/\.[ch]$/.test(file.name))
    )
      return notify("Select a C symbol first.");
    if (r.busy) return notify("Wait for the current run to finish.");
    try {
      planRename(prepareRename(file, id, offset, w.files));
      modal("rename-symbol");
    } catch (error) {
      notify(err(error));
    }
  }
  const focusCell = (id: string) =>
    requestAnimationFrame(() => {
      revealCell.current(id);
      select(id);
      const v = editors.current.get(id);
      v?.focus();
      document
        .querySelector(`[data-cell="${id}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  const put = (f: Doc) => set((old) => insertFile(old, f));
  // Focus the newly mounted editor in the same commit as the tab change.
  // A deferred animation frame could lose the first shortcut to the tab button.
  const navigation = useRef<Location | null>(null);
  useLayoutEffect(() => {
    const target = navigation.current;
    if (!target || target.doc.id !== w.active) return;
    navigation.current = null;
    const { doc, cell: cellId, line, col, len } = target;
    const view = editors.current.get(cellId ?? doc.id);
    if (cellId) {
      revealCell.current(cellId);
      select(cellId);
      document
        .querySelector(`[data-cell="${cellId}"]`)
        ?.scrollIntoView({ block: "nearest" });
    }
    if (view && line) jump(view, line, col, len);
    else if (view && !doc.cells) view.focus();
  }, [w]);
  const open = (location: Location, docs = [location.doc]) => {
    const { doc } = location;
    navigation.current = location;
    if (s.dock === "Full screen") r.setPanel(null);
    if (doc.id !== w.active) {
      position([1, 1]);
      select("");
    }
    set((old) => ({
      ...old,
      active: doc.id,
      tabs: [...new Set([...old.tabs, ...docs.map((f) => f.id)])],
    }));
    if (narrow) sidebar(null);
  };
  const dismiss = (docs: Doc[], remove = false) =>
    set((old) => {
      const ids = new Set(docs.map((f) => f.id));
      const tabs = old.tabs.filter((id) => !ids.has(id));
      const active = ids.has(old.active)
        ? (old.tabs
            .slice(0, old.tabs.indexOf(old.active))
            .findLast((id) => !ids.has(id)) ??
          tabs[0] ??
          "")
        : old.active;
      return {
        ...old,
        tabs,
        active,
        files: remove ? old.files.filter((f) => !ids.has(f.id)) : old.files,
      };
    });
  // Patch the current document. A dialog can stay open while a run delivers
  // outputs, so writing back the copy it opened with would discard them.
  function patchFile(id: string, patch: (current: Doc) => Doc) {
    if (r.watches.enabled(id))
      r.watches.message(id, "Source changed. Run to refresh values.");
    set((old) => ({
      ...old,
      files: old.files.map((doc) => (doc.id === id ? patch(doc) : doc)),
    }));
    if (r.busy || r.profile || r.coverage || r.problems.length)
      r.clearProblems();
  }
  const update = (f: Doc) => patchFile(f.id, () => f);
  function cells(next: Cell[]) {
    if (file) update({ ...file, cells: editedCells(file, next) });
  }
  function onProblem(p: Problem) {
    if (!p.file) {
      r.show("Terminal");
      return;
    }
    const match = p.file.match(/^cell-(\d+)\.c$/);
    const doc = w.files.find((f) =>
      match ? f.id === r.owner : f.name === p.file,
    );
    if (!doc) return r.show("Terminal");
    if (s.dock === "Full screen" || narrow) r.setPanel(null);
    open({
      doc,
      cell: match ? doc.cells?.[+match[1] - 1]?.id : undefined,
      line: p.line,
      col: p.col,
    });
  }
  const run = () => file && r.run(file);
  const runCurrent = () => {
    if (!file?.cells) return run();
    r.run(
      file,
      file.cells.findIndex((c) => c.id === currentId()),
    );
  };
  const create = (kind = "New file", f?: Doc) => {
    choose(f);
    mode(kind);
    invalid("");
    rename(
      f?.name ??
        (kind === "Rename workspace"
          ? w.name
          : unique(
              kind === "New notebook" ? "untitled.ccnb" : "untitled.c",
              w.files,
            )),
    );
    modal("name");
  };
  function submitName() {
    const trimmed = name.trim();
    if (purpose === "Rename workspace") {
      if (!trimmed || trimmed.length > 48)
        return invalid("Choose a name up to 48 characters.");
      if (
        others.some(
          (p) => p.workspace.name.toLowerCase() === trimmed.toLowerCase(),
        )
      )
        return invalid("This workspace name is already in use.");
      set({ ...w, name: trimmed });
    } else {
      if (!validName(trimmed))
        return invalid(
          "Use letters, numbers, spaces, _ or - and a supported extension.",
        );
      if (
        w.files.some(
          (f) =>
            f.id !== target?.id &&
            f.name.toLowerCase() === trimmed.toLowerCase(),
        )
      )
        return invalid("This filename is already in use.");
      if (target) {
        if (!!target.cells !== trimmed.endsWith(".ccnb"))
          return invalid("Notebook files must keep their .ccnb extension.");
        patchFile(target.id, (doc) => ({ ...doc, name: trimmed }));
      } else put(newDoc(trimmed));
    }
    close();
    if (narrow) sidebar(null);
  }
  function snapshot(files: Doc[]) {
    if (files.length > historyLimit)
      return notify(
        `History holds up to ${historyLimit} files. Download a ZIP for larger selections.`,
      );
    history((v) => files.reduce(backup, v));
    notify(
      files.length === 1
        ? "Snapshot saved in History"
        : `${files.length} snapshots saved in History`,
    );
  }
  function duplicate(files: Doc[]) {
    try {
      const copies: Doc[] = [];
      for (const f of files)
        copies.push(
          newDoc(unique(f.name, [...w.files, ...copies]), serialize(f)),
        );
      set((old) => copies.reduce(insertFile, old));
      if (narrow) sidebar(null);
      return copies;
    } catch (e) {
      notify(err(e));
    }
  }
  function copyFiles(files: Doc[]) {
    // Capture contents now, even if the originals change or are deleted before paste.
    setClipboard(structuredClone(files));
    notify(
      files.length === 1
        ? "Copied " + files[0].name
        : `Copied ${files.length} files`,
    );
  }
  function pasteFiles() {
    if (!clipboard.length) return;
    const copies = duplicate(clipboard);
    if (!copies) return;
    selection.replace(copies);
    sidebarRef.current?.focus();
    notify(
      copies.length === 1
        ? "Pasted " + copies[0].name
        : `Pasted ${copies.length} files`,
    );
  }
  function requestDelete(files: Doc[]) {
    // The trigger row may be removed when the dialog closes.
    if (sidebarRef.current?.contains(document.activeElement))
      sidebarRef.current.focus();
    setDeleting(files);
    modal("delete");
  }
  function highlightSaveStatus() {
    // Count distinct shortcuts only. Never cover a warning or claim a pending save succeeded.
    const now = Date.now();
    if (
      writable &&
      saved === "Saved locally" &&
      !dialog &&
      now >= remindAfter.current
    ) {
      recentSaves.current = recentSaves.current.filter((t) => now - t < 60_000);
      if (recentSaves.current.push(now) >= 5 && !notice) {
        recentSaves.current = [];
        remindAfter.current = now + 15 * 60_000;
        showSaveTip(true);
      }
    }
    const badge = saveStatus.current;
    if (!badge) return;
    for (const animation of badge.getAnimations()) animation.cancel();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const glow = {
      offset: 0.3,
      color: "var(--save-highlight)",
      filter:
        "drop-shadow(0 0 3px color-mix(in srgb, currentColor 40%, transparent))",
    };
    badge.animate(
      reduced
        ? [glow]
        : [
            { offset: 0.15, transform: "translateX(-1.5px)" },
            { ...glow, transform: "translateX(1px)" },
            { offset: 0.5, transform: "none" },
          ],
      { duration: 540, easing: "ease-out" },
    );
  }
  function downloadFiles(files: Doc[]) {
    if (files.length > 1) void exportZip(files, w.name + "-selection");
    else exportFile(files[0]);
  }
  function onFileKey(e: React.KeyboardEvent) {
    const files = selection.files;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === "v" && clipboard.length) {
      if (!e.repeat) pasteFiles();
    } else if (!files.length) return;
    else if (!mod && key === "delete") requestDelete(files);
    else if (mod && key === "c") copyFiles(files);
    else if (mod && key === "d") {
      if (!e.repeat) duplicate(files);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  function exportFile(f = file) {
    if (!f) return;
    const data = serialize(f);
    download(f.name, data);
    notify("Downloaded " + f.name);
  }
  async function exportZip(files: Doc[], name: string) {
    try {
      const { zipSync, strToU8 } = await import("fflate");
      download(
        name + ".zip",
        zipSync(
          Object.fromEntries(files.map((f) => [f.name, strToU8(serialize(f))])),
        ),
      );
    } catch (e) {
      notify(err(e));
    }
  }
  function switchTo(project: Project) {
    if (r.busy) return notify("Finish or stop the current run first.");
    activate({
      ...project,
      settings: s,
      others: [
        { workspace: w, versions },
        ...others.filter((p) => p !== project),
      ],
    });
  }
  function applyImport(batch: ImportBatch, destination: Destination) {
    if (r.busy) return;
    const { next, conflicts } = importPlan(w, batch, destination);
    if (destination === "separate")
      return switchTo({ workspace: next, versions: [] });
    if (destination === "replace") history((v) => conflicts.reduce(backup, v));
    set(next);
    r.clearProblems();
    close();
    notify(`Opened ${batch.files.length} file(s)`);
    if (narrow) sidebar(null);
  }
  async function importFiles(input: File[]) {
    if (!input.length || dialog || importing.current) return;
    importing.current = true;
    try {
      const batch = await readImport(input);
      const current = liveWorkspace.current;
      const { conflicts, repeated } = importPlan(current, batch, "both");
      if (
        batch.archive ||
        batch.skipped.length ||
        conflicts.length ||
        repeated
      ) {
        const used = new Set(
          [current, ...others.map((p) => p.workspace)].map((w) =>
            w.name.toLowerCase(),
          ),
        );
        let name = batch.name;
        for (let i = 2; used.has(name.toLowerCase()); i++)
          name = batch.name.slice(0, 42) + " (" + i + ")";
        preview({ ...batch, name });
        modal("import");
        return;
      }
      set((old) => batch.files.reduce(insertFile, old));
      notify(`Opened ${batch.files.length} file(s)`);
      if (narrow) sidebar(null);
    } catch (e) {
      notify("Import failed · " + err(e));
    } finally {
      importing.current = false;
    }
  }
  const pick = () => filePicker.current?.click();
  async function format(id = currentId()) {
    const v = editors.current.get(id);
    if (
      !v ||
      !file ||
      (!file.cells && !/\.[ch]$/.test(file.name)) ||
      file.cells?.find((c) => c.id === id)?.kind === "markdown"
    )
      return notify("Select C code first.");
    const before = v.state.doc;
    try {
      const lib = await import("@wasm-fmt/clang-format/vite");
      await lib.default();
      if (before !== v.state.doc) return notify("Code changed. Format again.");
      const result = lib.format(
        before.toString(),
        "code.c",
        `{BasedOnStyle: LLVM, IndentWidth: ${s.indent}, ColumnLimit: 100}`,
      );
      v.dispatch({
        changes: {
          from: 0,
          to: before.length,
          insert: file.cells ? result.trimEnd() : result,
        },
      });
      v.focus();
      notify("Formatted with clang-format");
    } catch (e) {
      notify("Format failed · " + err(e));
    }
  }
  function include(header: string) {
    if (!file || (!file.cells && !/\.[ch]$/.test(file.name)))
      return notify("Select a C file or notebook first.");
    const inc = includeLine(header);
    if (included(file).has(header)) return notify("Header already included.");
    if (file.cells) {
      const current = file.cells.findIndex(
        (c) => c.id === selected && c.kind !== "markdown",
      );
      const i =
        current >= 0 && file.executionMode !== "top-to-bottom"
          ? current
          : file.cells.findIndex((c) => c.kind !== "markdown");
      if (i < 0) cells([...file.cells, cell("code", inc + "\n")]);
      else
        cells(
          file.cells.with(i, {
            ...file.cells[i],
            source: inc + "\n" + file.cells[i].source,
          }),
        );
    } else update({ ...file, source: inc + "\n" + file.source });
    notify("Added " + header);
    if (narrow) sidebar(null);
  }
  // Only point at source that still matches the recorded run.
  const recorded = r.visualization?.file;
  const highlighted =
    r.panel === "Visualizer" &&
    recorded &&
    recorded.id === file?.id &&
    recorded.source === file.source &&
    recorded.cells?.length === file.cells?.length &&
    !recorded.cells?.some(
      (c, i) =>
        c.id !== file.cells?.[i].id ||
        c.source !== file.cells[i].source ||
        c.kind !== file.cells[i].kind,
    )
      ? r.visualization?.steps[r.stepIndex]
      : undefined;
  function editor(i = -1): EditorProps {
    const f = file!,
      c = f.cells?.[i],
      id = c?.id ?? f.id;
    return {
      identity: id,
      onDefinition: (offset) => goToDefinition(id, offset),
      onReferences: (offset) => findReferences(id, offset),
      onCodeMenu: (view, offset, x, y) => {
        const items = codeActions(view, offset, {
          rename: () => renameSymbol(id, offset),
          definition: () => goToDefinition(id, offset),
          references: () => findReferences(id, offset),
          find: () => searchEditor(view),
          format: () => format(id),
          busy: r.busy,
          notify,
        });
        openMenu("code", items, x, y, view);
      },
      coverage:
        r.panel === "Coverage" && r.coverage?.file.id === f.id
          ? r.coverage.lines.filter((l) => l.cell === i)
          : undefined,
      playbackLine: highlighted?.cell === i ? highlighted.line : undefined,
      complete: (text, pos) => r.complete(f, i, text, pos),
      completionScope: { file: f, files: w.files },
      text: c?.source ?? f.source,
      name: c ? `cell-${i + 1}.c` : f.name,
      settings: s,
      md: f.name.endsWith(".md"),
      problems: !c || r.owner === f.id ? r.problems : emptyProblems,
      onReady: (v) => {
        if (v) editors.current.set(id, v);
        else editors.current.delete(id);
      },
      onFocus: () => {
        select(id);
      },
      onPosition: (a, b) => position([a, b]),
      onRun: (advance) => {
        r.run(f, c ? i : undefined);
        if (c && advance) {
          if (f.cells?.[i + 1]) focusCell(f.cells[i + 1].id);
          else add.current("code");
        }
      },
      onChange: (text) => {
        if (c && f.cells && text !== c.source) {
          const next = f.cells.with(i, { ...c, source: text });
          cells(next);
        } else if (!c && text !== f.source) update({ ...f, source: text });
      },
    };
  }

  useEffect(() => {
    document.documentElement.dataset.theme = s.theme;
  }, [s.theme]);
  useEffect(() => {
    document.title = (file ? file.name + " · " : "") + "CLOVER NOTEBOOK";
    document
      .querySelector(".tab.current")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [file?.name, w.active]);
  useEffect(() => {
    if (!writable || !dirty) return;
    let active = true;
    let flushed = false;
    function write() {
      if (flushed) return;
      flushed = true;
      clearTimeout(id);
      persist({
        workspace: w,
        settings: s,
        versions,
        others: initial.others,
      }).then(
        () => {
          if (active) {
            save("Saved locally");
            setStored({ workspace: w, settings: s, versions });
          }
        },
        (e) => {
          if (active) {
            const message =
              e instanceof StorageConflict
                ? "Newer work in another tab. Export these edits before reloading."
                : "Storage unavailable. Download a copy.";
            save("Unsaved · export a copy");
            notify(message);
          }
        },
      );
    }
    function onHidden() {
      if (document.visibilityState === "hidden") write();
    }
    const id = window.setTimeout(write, 180);
    window.addEventListener("pagehide", write);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      active = false;
      clearTimeout(id);
      window.removeEventListener("pagehide", write);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [w, s, versions, writable, dirty, initial.others]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (menu) {
          pop(null);
          menu.view?.focus();
        } else if (focused && !dialog && !e.defaultPrevented && !e.isComposing)
          toggleFocus();
        else if (narrow && !dialog) sidebar(null);
        return;
      }
      const mod = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase();
      if (mod && k === "s" && !e.altKey && !e.isComposing) {
        e.preventDefault();
        if (e.repeat) return;
        if (!e.shiftKey) return highlightSaveStatus();
        if (dialog) return;
        const inExplorer =
          side === "Explorer" && sidebarRef.current?.contains(e.target as Node);
        if (inExplorer && selection.files.length)
          downloadFiles(selection.files);
        else exportFile();
        pop(null);
        return;
      }
      if (dialog) return;
      if (e.key === "F2" && (e.target as HTMLElement)?.closest(".cm-editor"))
        renameSymbol();
      else if (e.key === "F5") {
        if (e.shiftKey) r.stop();
        else run();
      } else if (mod && k === "k") modal("palette");
      else if (mod && k === "o") pick();
      else if (mod && k === "b") sidebar(side ? null : "Explorer");
      else if (mod && e.altKey && k === "n") create();
      else if (mod && k === ",") prefs();
      else if (mod && (e.code === "Backquote" || k === "`")) panelToggle();
      else if (e.altKey && e.shiftKey && k === "f") void format();
      else if (
        mod &&
        k === "enter" &&
        !(e.target as HTMLElement)?.closest(".cm-editor")
      )
        runCurrent();
      else return;
      pop(null);
      e.preventDefault();
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  const menuRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (menu?.view)
      menuRef.current
        ?.querySelector<HTMLButtonElement>("button:enabled")
        ?.focus();
  }, [menu]);
  function openMenu(
    id: string,
    items: Action[],
    x: number,
    y: number,
    view?: EditorView,
  ) {
    const left = Math.max(6, Math.min(innerWidth - 258, x)),
      top = Math.max(6, Math.min(innerHeight - 48 - items.length * 35, y));
    pop({ id, items, left, top, view });
  }
  function menuAt(
    id: string,
    items: Action[],
    e: React.MouseEvent,
    right = false,
  ) {
    const b = e.currentTarget.getBoundingClientRect();
    openMenu(id, items, right ? b.right - 246 : b.left, b.bottom + 6);
  }
  function fileActions(files: Doc[], explorer = false): Action[] {
    const [f] = files;
    const many = files.length > 1;
    const paste: Action = {
      label: "Paste",
      icon: <ClipboardPaste />,
      do: pasteFiles,
      disabled: !clipboard.length,
    };
    if (!f) return [paste];
    const items: Action[] = [
      {
        label: many ? "Open selected" : "Open",
        icon: <FolderOpen />,
        do: () => open({ doc: f }, files),
      },
    ];
    if (!many)
      items.push({
        label: "Rename",
        icon: <Pencil />,
        do: () => create("Rename file", f),
      });
    if (explorer)
      items.push(
        {
          label: many ? "Copy selected" : "Copy",
          icon: <Copy />,
          do: () => copyFiles(files),
        },
        paste,
      );
    return [
      ...items,
      { label: "Duplicate", icon: <CopyPlus />, do: () => duplicate(files) },
      {
        label: many ? "Download ZIP" : "Download",
        icon: <Download />,
        do: () => downloadFiles(files),
      },
      {
        label: many ? "Save snapshots" : "Save snapshot",
        icon: <Camera />,
        do: () => snapshot(files),
      },
      {
        label: many ? "Delete selected" : "Delete",
        icon: <Trash2 />,
        do: () => requestDelete(files),
      },
    ];
  }
  const fileMenu = (e: React.MouseEvent, files: Doc[], explorer = false) => {
    e.preventDefault();
    e.stopPropagation();
    const bounds = e.currentTarget.getBoundingClientRect();
    openMenu(
      explorer ? "explorer" : "doc",
      fileActions(files, explorer),
      e.clientX || bounds.left,
      e.clientY || bounds.bottom,
    );
  };
  const editAction = (fn: (v: EditorView) => boolean) => () => {
    const v = currentEditor();
    if (v) {
      v.focus();
      fn(v);
    } else notify("Select an editor first.");
  };
  const compact = s.density !== "default";
  const textOnly = s.density === "text";
  const actions: Record<string, Action[]> = {
    File: [
      {
        label: "New file",
        do: () => create(),
        key: "Ctrl Alt N",
        icon: <FilePlus2 />,
      },
      {
        label: "New notebook",
        do: () => create("New notebook"),
        icon: <BookOpen />,
      },
      ...(others.length
        ? [
            {
              label: "Switch workspace",
              do: () => modal("workspaces"),
              disabled: r.busy,
            },
          ]
        : []),
      { label: "Open files…", do: pick, key: "Ctrl O", icon: <FolderOpen /> },
      {
        label: "Download file",
        do: () => exportFile(),
        key: "Ctrl Shift S",
        disabled: !file,
        icon: <Download />,
      },
      ...(file?.cells
        ? [
            {
              label: "Download without outputs",
              do: () => download(file.name, serialize(file, false)),
            },
          ]
        : []),
      {
        label: "Export workspace ZIP",
        do: () => exportZip(w.files, w.name),
        disabled: !w.files.length,
      },
      {
        label: "Save snapshot",
        do: () => file && snapshot([file]),
        disabled: !file,
      },
      {
        label: "Rename file",
        do: () => create("Rename file", file),
        disabled: !file,
      },
      {
        label: "Close tab",
        do: () => file && dismiss([file]),
        disabled: !file,
      },
    ],
    Edit: [
      { label: "Undo", do: editAction(undo), key: "Ctrl Z" },
      { label: "Redo", do: editAction(redo), key: "Ctrl Y" },
      {
        label: "Find and replace",
        do: editAction(searchEditor),
        key: "Ctrl F",
      },
      {
        label: "Rename symbol",
        do: renameSymbol,
        key: "F2",
        disabled: !file || r.busy,
      },
      {
        label: "Go to definition",
        key: "F12",
        do: () => goToDefinition(),
        disabled: !file,
      },
      {
        label: "Find references",
        key: "Shift F12",
        do: () => findReferences(),
        disabled: !file,
      },
      { label: "Go to line", do: editAction(gotoLine), key: "Ctrl G" },
      { label: "Toggle comment", do: editAction(toggleComment), key: "Ctrl /" },
      { label: "Format C", do: format, key: "Alt Shift F", disabled: !file },
      { label: "Settings", do: () => prefs(), key: "Ctrl ," },
    ],
    View: [
      {
        label: "Compact view",
        checked: compact,
        do: () => change({ density: compact ? "default" : "compact" }),
      },
      {
        label: "Hide icons",
        checked: textOnly,
        do: () => change({ density: textOnly ? "compact" : "text" }),
      },
      {
        label: focused ? "Exit focus view" : "Focus view",
        icon: focused ? <Minimize /> : <Maximize />,
        do: toggleFocus,
        disabled: !hasCode || r.busy,
      },
      { label: "Command palette", key: "Ctrl K", do: () => modal("palette") },
      {
        label: "Toggle sidebar",
        key: "Ctrl B",
        do: () => sidebar(side ? null : "Explorer"),
      },
      { label: "Toggle terminal", key: "Ctrl `", do: panelToggle },
      {
        label: "Search workspace",
        key: "Ctrl Shift F",
        do: searchWorkspace,
      },
      { label: "Variables", do: () => sidebar("Variables") },
      { label: "TODO Explorer", do: () => sidebar("TODO Explorer") },
      { label: "Libraries", do: () => sidebar("Libraries") },
      { label: "History", do: () => sidebar("History") },
      { label: "Extensions", do: () => sidebar("Extensions") },
      {
        label: "Toggle theme",
        do: () => change({ theme: s.theme === "dark" ? "light" : "dark" }),
      },
      { label: "Toggle word wrap", do: () => change({ wrap: !s.wrap }) },
    ],
    Run: [
      {
        label: file?.cells ? "Run all cells" : "Run program",
        key: "F5",
        do: run,
        disabled: r.busy || !canRun,
      },
      ...(file?.cells
        ? [
            {
              label: ordered ? "Run through current cell" : "Run current cell",
              key: "Ctrl Enter",
              do: runCurrent,
              disabled: r.busy,
            },
            {
              label: "Notebook execution mode…",
              do: () => modal("execution"),
              disabled: r.busy,
            },
            ...(ordered
              ? []
              : [
                  {
                    label: "Restart session",
                    do: () => r.restart(file),
                    disabled: r.busy || !r.history,
                  },
                ]),
          ]
        : []),
      {
        label: file?.cells ? "Visualize all cells" : "Visualize execution",
        icon: <Workflow />,
        do: () => file && r.run(file, undefined, "visualize"),
        disabled: r.busy || !canRun,
      },
      {
        label: "Run with coverage",
        do: () => file && r.run(file, undefined, "coverage"),
        disabled: r.busy || !canRun,
      },
      {
        label: "Profile execution",
        do: () => file && r.run(file, undefined, "profile"),
        disabled: r.busy || !canRun,
      },
      {
        label: "Build only",
        do: () => file && r.run(file, undefined, "check"),
        disabled: r.busy || !canRun,
      },
      {
        label: "Export WebAssembly",
        do: () => file && r.run(file, undefined, "wasm"),
        disabled: r.busy || !canRun,
      },
      { label: "Stop", key: "Shift F5", do: () => r.stop(), disabled: !r.busy },
      {
        label: "Compiler settings",
        do: () => prefs(1),
        icon: <SlidersHorizontal />,
      },
      {
        label: "Terminal settings",
        do: () => prefs(2),
        icon: <SquareTerminal />,
      },
    ],
    Help: [
      { label: "Keyboard shortcuts", do: () => modal("keys") },
      { label: "About CLOVER", do: () => modal("about") },
    ],
  };
  const all = Object.values(actions).flat();
  const status =
    saved === "Saved locally" ? (dirty ? "Saving…" : saved) : saved;
  const layout = (
    <div
      data-density={s.density}
      className={focused ? "app focus-view" : "app"}
      style={{ "--font": s.font + "px" } as React.CSSProperties}
      onClickCapture={(e) => {
        if (!selection.selecting || dialog) return;
        const target = e.target as Element;
        // Leave selection gestures and the Explorer menu in charge of their own state.
        if (target.closest(".file-check, .selection-menu, .file-row .icon"))
          return;
        if (menu?.id === "explorer" && target.closest('[role="menu"]')) return;
        if (
          (e.shiftKey || e.ctrlKey || e.metaKey) &&
          target.closest(".file-name")
        )
          return;
        selection.selectAll(false);
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          drop(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) drop(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        drop(false);
        void importFiles([...e.dataTransfer.files]);
      }}
    >
      <input
        type="file"
        multiple
        hidden
        ref={filePicker}
        accept=".ccnb,.c,.h,.txt,.csv,.json,.md,.dat,.zip"
        onChange={(e) => {
          void importFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      {focused && (
        <IconButton
          className="exit-focus"
          label="Exit focus view (Esc)"
          textLabel="Exit focus"
          onClick={toggleFocus}
        >
          <Minimize />
        </IconButton>
      )}
      <header className="top">
        <div className="brand">
          <img src="./clover.svg" alt="" />
          CLOVER<span>NOTEBOOK</span>
        </div>
        <nav className="menubar">
          {Object.entries(actions).map(([label, items]) => (
            <button
              key={label}
              className={menu?.id === label ? "picked" : ""}
              onClick={(e) => menuAt(label, items, e)}
            >
              {label}
            </button>
          ))}
        </nav>
        <button
          className="quick"
          onClick={() => modal("palette")}
          aria-label="Search files and commands"
        >
          <Search />
          <span>Search files and commands</span>
          <kbd>Ctrl K</kbd>
        </button>
        <span className="fill" />
        <IconButton
          label="Command palette"
          textLabel="Commands"
          className="mini-search"
          onClick={() => modal("palette")}
        >
          <Search />
        </IconButton>
        <div className="layout-btns">
          <IconButton
            label="Toggle sidebar"
            textLabel="Sidebar"
            onClick={() => sidebar(side ? null : "Explorer")}
          >
            <PanelLeft />
          </IconButton>
          <IconButton
            label="Toggle terminal"
            textLabel="Terminal"
            onClick={panelToggle}
            className={r.panel ? "mint" : ""}
          >
            <SquareTerminal />
          </IconButton>
        </div>
        <span className="separator" />
        <button
          className="std"
          aria-label="C standard"
          onClick={(e) =>
            menuAt(
              "standard",
              [
                ...standards
                  .filter((id) => id.startsWith("c"))
                  .map((standard) => ({
                    label: standard.toUpperCase(),
                    year: standardYears[standard],
                    disabled: !availableStandard(standard),
                    comingSoon: !availableStandard(standard),
                    do: () => change({ standard }),
                  })),
                { label: "More compiler settings…", do: () => prefs(1) },
              ],
              e,
              true,
            )
          }
        >
          {s.standard.toUpperCase()}
          <ChevronDown />
        </button>
        <div className={"run " + (r.busy ? "stop" : "")}>
          <button
            disabled={!r.busy && !canRun}
            onClick={() => (r.busy ? r.stop() : run())}
            title={
              r.busy
                ? "Stop (Shift+F5)"
                : file?.cells
                  ? "Run all cells from a fresh session (F5)"
                  : "Run (F5)"
            }
          >
            {r.busy ? (
              <Square fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
            {r.busy ? "Stop" : primary}
          </button>
          <button
            title="Run options"
            aria-label="Run options"
            onClick={(e) => menuAt("Run", actions.Run, e, true)}
          >
            {textOnly ? "More" : <ChevronDown />}
          </button>
        </div>
        <IconButton
          label="All commands"
          textLabel="Menu"
          className="mobile-menu"
          onClick={() => modal("palette")}
        >
          <MoreHorizontal />
        </IconButton>
      </header>
      <div className="workbench">
        <NavigationRail
          key={narrow ? "overlay" : "docked"}
          narrow={narrow}
          side={side}
          select={(item) =>
            item === "Search" && side !== "Search"
              ? searchWorkspace()
              : sideToggle(item)
          }
          shortcuts={() => modal("keys")}
          dark={s.theme === "dark"}
          toggleTheme={() =>
            change({ theme: s.theme === "dark" ? "light" : "dark" })
          }
          settings={() => prefs()}
        />
        {side && narrow && (
          <div className="side-shade" onClick={() => sidebar(null)} />
        )}
        {side && (
          <Sidebar
            side={side}
            workspace={w}
            file={file}
            narrow={narrow}
            close={() => sidebar(null)}
            open={open}
            create={() => create()}
            importFiles={pick}
            sidebarRef={sidebarRef}
            selection={selection}
            onFileKey={onFileKey}
            paste={clipboard.length ? pasteFiles : undefined}
            fileMenu={(e, files) => fileMenu(e, files, true)}
            menuOpen={!!menu}
            selectionMenu={(e, files) =>
              menuAt("explorer", fileActions(files, true), e)
            }
            switchWorkspace={
              others.length ? () => modal("workspaces") : undefined
            }
            renameWorkspace={() => create("Rename workspace")}
            insert={include}
            example={(name, text) => {
              put(newDoc(unique(name, w.files), text));
              if (narrow) sidebar(null);
            }}
            versions={versions}
            restore={(v) => duplicate([v.file])}
            saveVersion={() => file && snapshot([file])}
            clear={() => modal("clear")}
          >
            {side === "Variables" && (
              <Variables
                key={file?.id}
                file={canRun ? file : undefined}
                watches={r.watches}
                busy={r.busy}
              />
            )}
            {side === "Extensions" && (
              <Extensions
                key={currentId()}
                extensions={extensions}
                change={setExtensions}
                file={file}
                active={currentId()}
                editor={currentEditor}
                onApply={() => {
                  if (narrow) sidebar(null);
                }}
              />
            )}
          </Sidebar>
        )}
        <main>
          <div className="tabline">
            <div className="tabs">
              {w.tabs
                .map((id) => w.files.find((f) => f.id === id)!)
                .filter(Boolean)
                .map((f) => (
                  <div
                    key={f.id}
                    className={"tab " + (f === file ? "current" : "")}
                    onContextMenu={(e) => fileMenu(e, [f])}
                    onAuxClick={(e) => {
                      if (e.button === 1) dismiss([f]);
                    }}
                  >
                    <button onClick={() => open({ doc: f })}>
                      <FileIcon name={f.name} />
                      {f.name}
                    </button>
                    <IconButton
                      label={"Close " + f.name}
                      textLabel="Close"
                      onClick={() => dismiss([f])}
                    >
                      <X />
                    </IconButton>
                  </div>
                ))}
            </div>
            <IconButton
              label="New…"
              textLabel="New"
              className="add-tab"
              onClick={(e) => menuAt("add", actions.File.slice(0, 3), e)}
            >
              <Plus />
            </IconButton>
            <span className="fill" />
            <span
              ref={saveStatus}
              className={saved === "Saved locally" ? "saved" : "saved error"}
              aria-busy={dirty && saved === "Saved locally"}
              title={
                status === "Saved locally"
                  ? "Changes are saved automatically in this browser"
                  : status
              }
            >
              {saved === "Saved locally" ? <CloudCheck /> : <TriangleAlert />}
              <span>
                {textOnly && status === "Saved locally" ? "Saved" : status}
              </span>
            </span>
            <IconButton
              label="Download file"
              textLabel="Download"
              title="Download file (Ctrl+Shift+S)"
              disabled={!file}
              onClick={() => exportFile()}
            >
              <Download />
            </IconButton>
            <IconButton
              label="File actions"
              textLabel="Actions"
              onClick={(e) =>
                file
                  ? fileMenu(e, [file])
                  : menuAt("File", actions.File, e, true)
              }
            >
              <MoreHorizontal />
            </IconButton>
          </div>
          <div className={"content " + (s.dock === "Right" ? "split" : "")}>
            {file ? (
              file.cells ? (
                <Notebook
                  key={file.id}
                  file={file}
                  active={selected}
                  chooseMode={() => modal("execution")}
                  select={select}
                  change={cells}
                  editor={editor}
                  runner={r}
                  revealRef={revealCell}
                  addRef={add}
                  focusCell={focusCell}
                  notify={notify}
                />
              ) : (
                <Editor key={file.id} {...editor()} />
              )
            ) : (
              <div className="empty">
                <img src="./clover.svg" alt="" />
                <h2>CLOVER NOTEBOOK</h2>
                <button onClick={() => create()}>
                  <FilePlus2 />
                  New C file
                </button>
                <button onClick={() => create("New notebook")}>
                  <BookOpen />
                  New notebook
                </button>
                <button onClick={pick}>
                  <FolderOpen />
                  Open files
                </button>
              </div>
            )}
            {r.panel && (
              <Terminal
                r={r}
                s={s}
                onProblem={onProblem}
                openSource={(doc) => open({ doc })}
                jumpToAnalysis={(cell, line) => {
                  const source = r.coverage?.file ?? r.profile?.file;
                  const doc = w.files.find((f) => f.id === source?.id);
                  if (doc) open({ doc, cell: doc.cells?.[cell]?.id, line });
                }}
                dock={(dock) => change({ dock })}
                notify={notify}
              />
            )}
          </div>
        </main>
      </div>
      <footer>
        <button
          className={"term-trigger " + (r.panel ? "on" : "")}
          onClick={panelToggle}
        >
          <SquareTerminal />
          Terminal
        </button>
        <button onClick={() => r.show("Problems")} title="Problems">
          {textOnly ? <span>Errors</span> : <CircleX />}
          {r.problems.filter((d) => d.severity === "error").length}
          {textOnly ? <span>Warnings</span> : <TriangleAlert />}
          {r.problems.filter((d) => d.severity === "warning").length}
        </button>
        <button
          className={r.busy ? "busy" : ""}
          onClick={() => (r.busy ? r.show("Terminal") : prefs(1))}
        >
          {r.busy ? <LoaderCircle className="spin" /> : <i className="dot" />}
          {r.busy ? r.status : "Clang 22"}
          <span className="platform">{!r.busy && "· WebAssembly"}</span>
        </button>
        <span className="fill" />
        <button className="location" onClick={editAction(gotoLine)}>
          Ln {pos[0]}, Col {pos[1]}
        </button>
        <button className="spaces" onClick={() => prefs()}>
          Spaces: {s.indent}
        </button>
        <span className="utf">UTF-8</span>
        <button onClick={() => prefs(1)}>
          {file?.cells ? (
            <>
              <BookOpen />C Notebook
            </>
          ) : file?.name.endsWith(".c") ? (
            <>
              <Hash />C
            </>
          ) : (
            file?.name.split(".").at(-1)?.toUpperCase()
          )}
        </button>
        <IconButton
          label="Terminal settings"
          textLabel="Settings"
          onClick={() => prefs(2)}
        >
          <PanelBottom />
        </IconButton>
      </footer>
      {menu && (
        <>
          <div
            className="curtain"
            onPointerDown={() => {
              // This overlay disappears before the click event fires.
              if (selection.selecting) selection.selectAll(false);
              pop(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              pop(null);
            }}
          />
          <div
            className={
              menu.id === "doc" || menu.id === "explorer"
                ? "popover app-menu file-menu"
                : "popover app-menu"
            }
            ref={menuRef}
            role="menu"
            aria-label={menu.view ? "Code actions" : undefined}
            onKeyDown={(e) => {
              if (!menu.view) return;
              if (e.key === "Tab") {
                e.preventDefault();
                pop(null);
                menu.view.focus();
                return;
              }
              if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key))
                return;
              e.preventDefault();
              const enabled = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:enabled",
                ),
              );
              const i = enabled.indexOf(e.target as HTMLButtonElement);
              const next =
                e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? enabled.length - 1
                    : (i + (e.key === "ArrowDown" ? 1 : -1) + enabled.length) %
                      enabled.length;
              enabled[next]?.focus();
            }}
            style={{ top: menu.top, left: menu.left }}
          >
            {menu.items.map((item) => (
              <button
                role={
                  item.checked === undefined ? "menuitem" : "menuitemcheckbox"
                }
                aria-checked={item.checked}
                disabled={item.disabled}
                className={
                  item.comingSoon
                    ? "pending-standard"
                    : item.divider
                      ? "menu-divider"
                      : undefined
                }
                aria-label={item.year ? item.label : undefined}
                aria-describedby={item.comingSoon ? "standard-hint" : undefined}
                aria-description={
                  item.year ? `Published in ${item.year}` : undefined
                }
                key={item.label}
                onClick={() => {
                  if (menu.id === "explorer") sidebarRef.current?.focus();
                  menu.view?.focus();
                  pop(null);
                  item.do();
                }}
              >
                {item.icon}
                {item.label}
                {item.comingSoon && (
                  <span className="standard-status">Coming soon</span>
                )}
                <span className="fill" />
                {item.year && (
                  <span className="standard-year" title="ISO publication year">
                    {item.year}
                  </span>
                )}
                {item.checked !== undefined && (
                  <span className="view-state" aria-hidden="true">
                    {item.checked ? "On" : "Off"}
                  </span>
                )}
                {item.key && <kbd>{item.key}</kbd>}
              </button>
            ))}
            {menu.items.some((item) => item.comingSoon) && (
              <span id="standard-hint" role="tooltip">
                {comingSoon}
              </span>
            )}
          </div>
        </>
      )}
      {dialog === "references" && references && (
        <Modal title="Find references" close={close}>
          <p>
            <code>{references.target.name}</code> · {references.doc.name} ·{" "}
            {references.target.occurrences.length} matches including the declaration
          </p>
          <SymbolSites
            {...references}
            jumpTo={(location) => {
              close();
              if (file !== references.doc)
                return notify("The document changed. Find references again.");
              open(location);
            }}
          />
        </Modal>
      )}
      {dialog === "rename-symbol" && renamePlan && (
        <RenameSymbol
          plan={renamePlan}
          close={close}
          commit={(next) => {
            if (file !== renamePlan.doc || r.busy)
              throw Error(
                "The document changed. Close this preview and try again.",
              );
            snapshot([file]);
            update(next);
            close();
          }}
        />
      )}
      {dialog === "import" && batch && (
        <ImportPreview
          batch={batch}
          workspace={w}
          busy={r.busy}
          close={close}
          apply={(destination) => applyImport(batch, destination)}
        />
      )}
      {dialog === "workspaces" && (
        <Modal title="Switch workspace" close={close}>
          <p>
            Current workspace · {w.name}. Switching resets live sessions. Files
            and saved outputs stay in each workspace.
          </p>
          {r.busy && <p>Finish or stop the current run first.</p>}
          {others.map((project, i) => (
            <button
              className="workspace-switch"
              key={i}
              disabled={r.busy}
              onClick={() => switchTo(project)}
            >
              {project.workspace.name} · {project.workspace.files.length} files
            </button>
          ))}
        </Modal>
      )}
      {dialog === "name" && (
        <Modal title={purpose} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitName();
            }}
          >
            <label>
              {purpose === "Rename workspace" ? "Workspace name" : "File name"}
              <input
                data-focus
                value={name}
                onFocus={(e) =>
                  e.target.setSelectionRange(
                    0,
                    name.lastIndexOf(".") > 0
                      ? name.lastIndexOf(".")
                      : name.length,
                  )
                }
                onChange={(e) => {
                  rename(e.target.value);
                  invalid("");
                }}
              />
            </label>
            {purpose !== "Rename workspace" && (
              <p className="muted">
                .c &nbsp; .h &nbsp; .ccnb &nbsp; .txt &nbsp; .md &nbsp; .json
                &nbsp; .csv &nbsp; .dat
              </p>
            )}
            {error && <p className="error">{error}</p>}
            <div className="actions">
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button className="primary">
                {purpose.startsWith("Rename") ? "Rename" : "Create"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === "delete" && deleting.length > 0 && (
        <Modal
          title={
            deleting.length === 1
              ? `Delete ${deleting[0].name}?`
              : `Delete ${deleting.length} files?`
          }
          close={close}
        >
          {deleting.length > 1 && (
            <ul className="delete-files">
              {deleting.map((f) => (
                <li key={f.id}>{f.name}</li>
              ))}
            </ul>
          )}
          <p>
            {deleting.length > historyLimit
              ? `Only the last ${historyLimit} files in this list will be recoverable from History. Download a ZIP first to keep them all.`
              : deleting.length === 1
                ? "A copy will stay in History until cleared or replaced by newer snapshots."
                : "Copies will stay in History until cleared or replaced by newer snapshots."}
          </p>
          <div className="actions">
            <button onClick={close}>Cancel</button>
            <button
              className="danger"
              onClick={() => {
                history((v) => deleting.reduce(backup, v));
                dismiss(deleting, true);
                const removed = new Set(deleting.map((f) => f.id));
                if (selection.files.some((f) => removed.has(f.id)))
                  selection.replace(
                    selection.files.filter((f) => !removed.has(f.id)),
                  );
                close();
              }}
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
      {dialog === "clear" && (
        <Modal title="Clear local history?" close={close}>
          <p>This permanently removes all saved snapshots and deleted files.</p>
          <div className="actions">
            <button onClick={close}>Cancel</button>
            <button
              className="danger"
              onClick={() => {
                history([]);
                close();
              }}
            >
              Clear history
            </button>
          </div>
        </Modal>
      )}
      {dialog === "settings" && (
        <Preferences s={s} change={change} close={close} start={tab} />
      )}
      {dialog === "execution" && file?.cells && (
        <ExecutionModeDialog
          file={file}
          close={close}
          change={(mode) => r.restart(file, mode)}
        />
      )}
      {dialog === "palette" && (
        <Palette
          items={[
            ...w.files.map((f) => ({
              label: f.name,
              do: () => open({ doc: f }),
              icon: <FileIcon name={f.name} />,
            })),
            ...all,
          ]}
          close={close}
        />
      )}
      {dialog === "keys" && (
        <Modal title="Keyboard shortcuts" close={close}>
          <div className="shortcuts">
            {helpKeys.map(([name, key]) => (
              <div key={name}>
                {name}
                <kbd>{key}</kbd>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {dialog === "about" && (
        <Modal title="CLOVER NOTEBOOK" close={close}>
          <p>Version 0.1 · Clang 22.1.8 · wasm32-wasi</p>
          <p>
            Code runs in this browser. The first build downloads about 29 MB.
            Export your files for a portable backup. Clearing site data removes
            local work and history.
          </p>
          <p>
            Choose the execution mode in the notebook toolbar. Ctrl+Enter runs
            the selected cell in Free mode. In Top to bottom mode, it starts
            fresh and runs through that cell. Run All always starts at the top.
            Use Declarations for functions and global types. Markdown renders on
            Ctrl+Enter.
          </p>
          <p>
            Use Libraries for the built-in headers and example programs. The
            Raylib adapter supports a subset of 2D calls.
          </p>
          <a href="./third-party/notices.txt" target="_blank" rel="noreferrer">
            Third-party notices
          </a>
        </Modal>
      )}
      {dragging && <div className="drop">Drop files to open</div>}
      {r.busy && (
        <button className="progress" onClick={() => r.show("Terminal")}>
          <LoaderCircle className="spin" />
          {r.status}
        </button>
      )}
      {saveTip && !dirty && !notice && !dialog && saved === "Saved locally" && (
        <div className="toast save-tip" role="status">
          <CloudCheck /> Clover saves automatically in this browser. You can
          keep typing.
        </div>
      )}
      {notice && (
        <div role="status" className="toast" onClick={() => toast("")}>
          <Check />
          {notice}
        </div>
      )}
    </div>
  );
  return <TextOnly value={textOnly}>{layout}</TextOnly>;
}
function Palette({ items, close }: { items: Action[]; close: () => void }) {
  const [query, search] = useState(""),
    [index, select] = useState(0);
  const matches = items.filter(
    (a) => !a.disabled && a.label.toLowerCase().includes(query.toLowerCase()),
  );
  function choose(action: Action) {
    close();
    action.do();
  }
  useEffect(() => {
    document
      .querySelector(".commands .picked")
      ?.scrollIntoView({ block: "nearest" });
  }, [index]);
  return (
    <Modal title="Search files and commands" close={close}>
      <input
        data-focus
        placeholder="Type a filename or command…"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          select(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[index]) {
            e.preventDefault();
            choose(matches[index]);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            select(
              Math.max(
                0,
                Math.min(
                  matches.length - 1,
                  index + (e.key === "ArrowDown" ? 1 : -1),
                ),
              ),
            );
          }
        }}
      />
      <div className="commands">
        {matches.map((a, i) => (
          <button
            key={a.label}
            className={i === index ? "picked" : ""}
            onClick={() => choose(a)}
          >
            {a.icon ?? <CommandIcon />}
            {a.label}
            <span className="fill" />
            {a.checked !== undefined && (
              <small aria-hidden="true">{a.checked ? "On" : "Off"}</small>
            )}
            {a.key && <kbd>{a.key}</kbd>}
          </button>
        ))}
        {!matches.length && <p>No results</p>}
      </div>
    </Modal>
  );
}
