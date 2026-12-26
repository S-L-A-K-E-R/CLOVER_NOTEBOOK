// These four come first, in this order, because import order sets the order of
// their styles in the bundle.
import { BrandMark } from "./ui/Brand";
import { ImportPreview } from "./ui/ImportPreview";
import { Variables } from "./ui/Variables";
import { DebuggerPanel } from "./ui/Debugger";
import { DebugBar } from "./workbench/DebugBar";
import {
  useBreakpoints,
  useDebugger,
  type Mark,
} from "./workbench/useDebugger";
import { listenForHints } from "./editor/hints";
import "./ui/focus.css";
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { CloudCheck, LoaderCircle, Minimize } from "lucide-react";
import { included, includeLine } from "./catalog";
import { clangFormat } from "./editor/clangFormat";
import { onSymbol } from "./editor/symbols";
import { historyLimit, type Cause } from "./history";
import {
  allFolders,
  isC23,
  newDoc,
  unique,
  type Cell,
  type Doc,
  type Kind,
  type Settings,
  type Workspace,
} from "./model";
import { Notice } from "./workbench/Notice";
import { viewOf } from "./ui/childWindow";
import { rememberLook } from "./loading/look";
import { motionScale } from "./motionSpeed";
import {
  isCodeFile,
  languageOf,
  workspaceLanguage,
  type Language,
} from "./language";
import { cellIndex, type Problem } from "./notebook";
import { err } from "./runtime/protocol";
import { useRunner, type WantedRun } from "./runtime/useRunner";
import type { Project, Saved } from "./storage";
import type { Source } from "./runtime/protocol";
import { trust } from "./links/place";
import type { UserLibrary } from "./userLibraries/library";
import type { Account } from "./sync/github";
import { chooseTheme } from "./theme";
import { themes } from "./themes";
import { codeActions } from "./ui/codeMenu";
import { rem } from "./ui/scale";
import { FileIcon, IconButton, TextOnly } from "./ui/common";
import { Editor, type EditorProps } from "./ui/Editor";
import { FileContents, useFileViews } from "./ui/fileViews";
import {
  fade,
  moveTerminal,
  relayout,
  resizeAll,
  reveal,
  rise,
  useMotionSpeed,
} from "./ui/motion";
import { useCodeFont } from "./ui/CodeFontControl";
import { useMinimapLook } from "./ui/MinimapControls";
import { NavigationRail } from "./ui/NavigationRail";
import { ExecutionModeDialog, Notebook } from "./ui/Notebook";
import { Preferences } from "./ui/Preferences";
import { RenameSymbol } from "./ui/RenameSymbol";
import { Sidebar, type Location, type Side } from "./ui/Sidebar";
import { Terminal } from "./ui/Terminal";
import { useFileSelection, useFileTree } from "./ui/useFileTree";
import { useSearchShortcuts } from "./ui/useSearchShortcuts";
import { ThemePalette, useTheme } from "./ui/useTheme";
import { canStayOnTop } from "./ui/childWindow";
import {
  AboutDialog,
  ClearHistoryDialog,
  DeleteDialog,
  MoveDialog,
  NameDialog,
  PinTerminalDialog,
  ReferencesDialog,
  ShortcutsDialog,
  WorkspacesDialog,
} from "./workbench/dialogs";
import { Menu, useMenu } from "./workbench/Menu";
import {
  applicationMenus,
  exportActions,
  fileActions,
  folderActions,
  minimapActions,
  paletteActions,
  accountActions,
  repositoryActions,
  workspaceActions,
} from "./workbench/menus";
import { CommitPanel } from "./workbench/CommitPanel";
import { AddKeyDialog } from "./workbench/AddKeyDialog";
import { AccountPicture } from "./workbench/GitHubAccount";
import { GitHubPanel } from "./workbench/GitHubPanel";
import { basename } from "./paths";
import { useLiveCheck } from "./runtime/useLiveCheck";
import { ProjectDialog } from "./workbench/ProjectDialog";
import { changeProject } from "./project/changeProject";
import { projectOptions } from "./project/projectOptions";
import { NewBranchDialog } from "./workbench/NewBranchDialog";
import { NewRepositoryDialog } from "./workbench/NewRepositoryDialog";
import { RemoveRepositoryDialog } from "./workbench/RemoveRepositoryDialog";
import { Palette } from "./workbench/Palette";
import { isPrintable } from "./print/sections";
import { OpenLinkDialog } from "./workbench/OpenLinkDialog";
import { TrustBar, TrustDialog } from "./workbench/Trust";
import { NewsDialog } from "./workbench/news/NewsDialog";
import { GuideDialog } from "./workbench/StartDialogs";
import { StartPage } from "./workbench/StartPage";
import { StatusBar } from "./workbench/StatusBar";
import { SwitchBranchDialog } from "./workbench/SwitchBranchDialog";
import { SyncDialog } from "./workbench/SyncDialog";
import { TabBar } from "./workbench/TabBar";
import { TopBar } from "./workbench/TopBar";
import { Tour } from "./workbench/tour/Tour";
import { TourInvite } from "./workbench/tour/TourInvite";
import {
  menuButtons,
  type Action,
  type Commands,
  type Dialog,
  type MenuName,
} from "./workbench/types";
import { loadTutorial } from "./tutorial/load";
import { tutorialNames } from "./tutorial/tutorial";
import { useAutosave } from "./workbench/useAutosave";
import { useConnection, type ConnectionState } from "./workbench/useConnection";
import { useEditorNavigation } from "./workbench/useEditorNavigation";
import { useFileCommands } from "./workbench/useFileCommands";
import { useHistory } from "./workbench/useHistory";
import { useImports } from "./workbench/useImports";
import { useMarkdownExport } from "./workbench/useMarkdownExport";
import {
  linkCopier,
  useLinks,
  useOpenedLink,
  type LinkState,
} from "./workbench/useLinks";
import { useNaming } from "./workbench/useNaming";
import { useNarrow } from "./workbench/useNarrow";
import { SetupDialog } from "./workbench/setup/SetupDialog";
import { StorageDialog } from "./workbench/StorageDialog";
import {
  useStorageSpace,
  type StorageSpace,
} from "./workbench/useStorageSpace";
import { useNotice } from "./workbench/useNotice";
import { ChangesBar } from "./workbench/ChangesBar";
import { LanguageOffer } from "./workbench/LanguageOffer";
import { DeletedFileDialog } from "./workbench/DeletedFileDialog";
import { NotebookChanges } from "./workbench/NotebookChanges";
import { useFileChanges } from "./workbench/useFileChanges";
import { useRepository } from "./workbench/useRepository";
import {
  useRepositoryKeys,
  type RepositoryKeys,
} from "./workbench/useRepositoryKeys";
import {
  useRepositoryList,
  type RepositoryList,
} from "./workbench/useRepositoryList";
import { useShortcuts } from "./workbench/useShortcuts";
import { useGitHubAccount } from "./workbench/useGitHubAccount";
import { useSignIn, type SignInState } from "./workbench/useSignIn";
import { useSync } from "./workbench/useSync";
import { useSymbolCommands } from "./workbench/useSymbolCommands";
import {
  terminalWindowAvailable,
  useTerminalWindow,
  type TerminalWindow,
} from "./workbench/useTerminalWindow";
import { useZoom } from "./workbench/useZoom";
import {
  useHeaderDocs,
  useLibraryChecks,
  useUserLibraries,
  type UserLibraries,
} from "./workbench/useUserLibraries";
import { RemoveLibraryDialog } from "./workbench/RemoveLibraryDialog";
import { exampleLibrary, libraryDocs } from "./userLibraries/copy";
import {
  closeTabs,
  copyFolder,
  emptyWorkspace,
  filesInside,
  insertFile,
  isCEditor,
  cppName,
  isCSource,
  isMarkdown,
  isRunnable,
  moveTabs,
  prependLine,
  patchDoc,
  sameSource,
  withCells,
} from "./workspace";
import { changeZoom } from "./zoom";
import { t } from "./i18n/translate";
import { useLanguage } from "./i18n/useLanguage";

const AddLibraryDialog = lazy(() =>
  import("./workbench/AddLibraryDialog").then((module) => ({
    default: module.AddLibraryDialog,
  })),
);
// Few people open it, and it brings a check for every library.
const LibraryCheck = lazy(() => import("./ui/LibraryCheck"));
// It colors code in many languages.
const PrintDialog = lazy(() => import("./workbench/PrintDialog"));

// How a workspace appears that replaces the one on screen.
type Arrival = {
  side?: Side;
  // It is not in storage, and need not be until the user changes it.
  temporary?: boolean;
};

const emptyProblems: Problem[] = [];
const noProjects: Project[] = [];
const noMarks: Mark[] = [];

export default function App({
  initial,
  writable,
}: {
  initial: Saved;
  writable: boolean;
}) {
  // Remount the runner and editors as one boundary. No
  // worker messages, undo stacks or captured values cross workspaces.
  const [current, activate] = useState<{
    data: Saved;
    epoch: number;
    arrival?: Arrival;
  }>({ data: initial, epoch: 0 });
  // First, so that a sign-in that is finishing comes before anything that uses it.
  const signIn = useSignIn();
  const connection = useConnection();
  const repositoryKeys = useRepositoryKeys(
    connection.connection?.token,
    signIn.signedIn,
  );
  const repositoryList = useRepositoryList(repositoryKeys, signIn.fetcher);
  const account = useGitHubAccount(repositoryKeys, signIn.fetcher);
  const userLibraries = useUserLibraries();
  const space = useStorageSpace();
  // Here, so that it stays open when another workspace opens.
  const terminalWindow = useTerminalWindow();
  const openedLink = useOpenedLink();
  return (
    <Workbench
      key={current.epoch}
      initial={current.data}
      writable={writable}
      signIn={signIn}
      connection={connection}
      repositoryKeys={repositoryKeys}
      repositoryList={repositoryList}
      account={account}
      userLibraries={userLibraries}
      space={space}
      terminalWindow={terminalWindow}
      switched={current.epoch > 0}
      arrival={current.arrival}
      openedLink={openedLink}
      activate={(data, arrival) =>
        activate({ data, arrival, epoch: current.epoch + 1 })
      }
    />
  );
}

// Owns the workspace and connects the pieces. Anything that can stand on its own
// belongs in src/workbench (shell UI and hooks) or src/workspace.ts (pure rules).
function Workbench({
  initial,
  writable,
  signIn,
  connection,
  repositoryKeys,
  repositoryList,
  account,
  userLibraries,
  space,
  terminalWindow,
  switched,
  arrival: { side: startSide = "Explorer", temporary = false } = {},
  openedLink,
  activate,
}: {
  initial: Saved;
  writable: boolean;
  signIn: SignInState;
  connection: ConnectionState;
  repositoryKeys: RepositoryKeys;
  repositoryList: RepositoryList;
  account?: Account;
  userLibraries: UserLibraries;
  space: StorageSpace;
  terminalWindow: TerminalWindow;
  switched: boolean;
  arrival?: Arrival;
  openedLink: LinkState;
  activate: (next: Saved, arrival?: Arrival) => void;
}) {
  // Stays undefined until it changes, so that opening Clover saves nothing.
  const [savedOthers, setOthers] = useState(initial.others);
  const others = savedOthers ?? noProjects;
  const [w, setWorkspace] = useState(initial.workspace),
    [s, setSettings] = useState(initial.settings);
  const history = useHistory(w, setWorkspace, initial.versions);
  useZoom(s.zoom);
  const narrow = useNarrow();
  const file = w.files.find((f) => f.id === w.active);
  const liveWorkspace = useRef(w);
  liveWorkspace.current = w;
  const headerDocs = useHeaderDocs(userLibraries.list);
  const liveHeaders = useRef(headerDocs);
  liveHeaders.current = headerDocs;
  useEffect(
    () =>
      listenForHints(
        () => liveWorkspace.current,
        s.parameterHelp,
        () => liveHeaders.current,
      ),
    [s.parameterHelp],
  );
  const [side, setSide] = useState<Side | null>(narrow ? null : startSide);
  useEffect(() => {
    if (narrow) setSide(null);
  }, [narrow]);
  // On small screens the sidebar covers the editor.
  const hideOverlay = () => {
    if (narrow) setSide(null);
  };
  const root = useRef<HTMLDivElement>(null);
  // Runs after the first render's own effects, so nothing slides in on load.
  useLayoutEffect(() => {
    root.current!.dataset.ready = "";
  }, []);
  const [dialog, showDialog] = useState<Dialog | null>(() =>
    // Say it at once, before the user starts to rely on the code.
    switched && initial.workspace.untrusted ? { type: "trust" } : null,
  );
  const { menu, openMenu, menuAt, menuBeside, closeMenu } = useMenu(
    s.zoom,
    s.density !== "default",
  );
  const { notice, notify, dismissNotice } = useNotice();
  useLanguage(s.language, () =>
    notify(
      t(
        "This language could not be downloaded. Check your connection, then choose it again.",
      ),
      "error",
    ),
  );
  const [dragging, setDragging] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const addCell = useRef<(kind: Kind) => void>(() => {});
  const tree = useFileTree(w);
  const selection = useFileSelection(w, tree.rows);
  const breakpoints = useBreakpoints(w.files);
  const r = useRunner(
    w,
    setWorkspace,
    s,
    notify,
    userLibraries.list,
    (wanted) => showDialog({ type: "trust", run: wanted }),
    breakpoints.start,
  );
  // Continues with what the user wanted to run, once they trust the code.
  const wantedRun = useRef<WantedRun>(undefined);
  useEffect(() => {
    const wanted = wantedRun.current;
    wantedRun.current = undefined;
    if (wanted && !w.untrusted) r.run(...wanted);
  }, [w.untrusted]);
  const libraryChecks = useLibraryChecks(r, notify);
  const terminalView = terminalWindow.view;
  // Makes room for the editor, unless the terminal has its own window.
  const hideTerminal = () => {
    if (!terminalView) r.setPanel(null);
  };
  const save = useAutosave({
    data: {
      workspace: w,
      settings: s,
      versions: history.steps,
      others: savedOthers,
    },
    initial: switched && !temporary ? undefined : initial,
    temporary,
    writable,
    space,
    notify,
    dialogOpen: !!dialog,
    noticeOpen: !!notice,
  });
  // Back from github.com: continue in the window the user came from.
  const { returned, clearReturned } = signIn;
  useEffect(() => {
    if (!returned) return;
    clearReturned();
    if (returned.place === "sync") showDialog({ type: "sync" });
    else setSide("GitHub");
    if (returned.problem) notify(returned.problem, "error");
  }, [returned]);
  const sync = useSync({
    connection,
    fetcher: signIn.fetcher,
    workspace: w,
    others,
    setWorkspace: history.because({ kind: "received" }),
    setOthers: (change) => setOthers((old) => change(old ?? noProjects)),
    onReceive: r.clearProblems,
    notify,
  });
  const textOnly = s.density === "text";
  const changeSettings = (patch: Partial<Settings>) => {
    const apply = () => setSettings((prev) => ({ ...prev, ...patch }));
    if ("density" in patch) relayout(apply);
    else if ("zoom" in patch) resizeAll(apply);
    else if ("dock" in patch) moveTerminal(apply);
    else apply();
  };
  const close = () => {
    showDialog(null);
    closeMenu();
  };

  const fileViews = useFileViews(file);
  // Assigned below, because showing changes needs the navigation first.
  const hideChanges = useRef<(opened: Doc) => void>(() => {});
  const navigation = useEditorNavigation({
    workspace: w,
    setWorkspace,
    file,
    onOpen: (location) => {
      fileViews.goTo(location);
      hideChanges.current(location.doc);
      if (s.dock === "Full screen") hideTerminal();
      hideOverlay();
    },
  });
  const { editors, selected, select, currentId, currentEditor, open } =
    navigation;
  const { searchWorkspace, searchEditor } = useSearchShortcuts(
    side,
    setSide,
    currentEditor,
    !!dialog,
  );
  const symbols = useSymbolCommands({
    file,
    files: w.files,
    busy: r.busy,
    understand: r.understand,
    navigation,
    showDialog,
    notify,
  });
  // The breakpoint whose condition is being written, as "id:line".
  const [condition, setCondition] = useState<string>();
  const debug = useDebugger({
    kept: breakpoints,
    runner: r,
    workspace: w,
    file,
    notify,
    // On a narrow screen it would cover the code.
    show: () => !narrow && setSide("Debugger"),
    openFile: (doc) => open({ doc }),
  });
  const fileCommands = useFileCommands({
    workspace: w,
    setWorkspace,
    history,
    patchFile,
    open,
    file,
    selection,
    sidebarRef,
    reveal: tree.reveal,
    showDialog,
    hideOverlay,
    notify,
  });
  const markdownExport = useMarkdownExport(w.files, notify);
  function switchTo(
    project: Project,
    {
      side,
      workspace = project.workspace,
    }: { side?: Side; workspace?: Workspace } = {},
  ) {
    if (r.busy)
      return notify(t("Finish or stop the current run first."), "hint");
    activate(
      {
        ...project,
        workspace,
        settings: s,
        others: [
          { workspace: w, versions: history.flush() },
          ...others.filter((p) => p !== project),
        ],
      },
      { side },
    );
  }
  const repository = useRepository({
    keys: repositoryKeys,
    fetcher: signIn.fetcher,
    workspace: w,
    others,
    busy: r.busy,
    setWorkspace: history.because({ kind: "received" }),
    addOther(project) {
      sync.restart();
      setOthers((old) => [...(old ?? noProjects), project]);
    },
    switchTo,
    onReceive: r.clearProblems,
    notify,
  });
  const links = useLinks({
    opened: openedLink,
    ready: repositoryKeys.ready && signIn.ready,
    repository,
    busy: r.busy,
    projects: () => [{ workspace: w, versions: history.flush() }, ...others],
    showSnippet(project, replaces) {
      const current = { workspace: w, versions: history.flush() };
      // Other people's code that was only looked at would pile up.
      const untouched =
        temporary &&
        w.untrusted &&
        w === initial.workspace &&
        !current.versions.length;
      activate(
        {
          ...project,
          settings: s,
          others:
            untouched || replaces?.workspace === w
              ? others.filter((p) => p !== replaces)
              : [current, ...others.filter((p) => p !== replaces)],
        },
        // Saving it at once would stop other tabs from saving their work.
        { temporary: save.healthy && !save.dirty },
      );
    },
    showOpening: (link) =>
      showDialog(link ? { type: "open-link", link } : null),
    notify,
  });
  const fileChanges = useFileChanges({
    repository,
    workspace: w,
    file,
    running: !!r.busy,
    editors,
    open(doc) {
      open({ doc });
      fileViews.showText(doc);
    },
    showDeleted: (file) => showDialog({ type: "deleted-file", file }),
    notify,
  });
  hideChanges.current = fileChanges.leaveNotebook;
  // Deletes a repository's workspace from this browser, after the user agreed.
  function removeRepository(workspace: Workspace) {
    if (workspace === w) {
      if (r.busy)
        return notify(t("Finish or stop the current run first."), "hint");
      const [next, ...rest] = others.length
        ? others
        : [{ workspace: emptyWorkspace(t("My workspace")), versions: [] }];
      activate({ ...next, settings: s, others: rest }, { side: "GitHub" });
    } else if (others.some((project) => project.workspace === workspace)) {
      sync.restart();
      setOthers((old) =>
        old?.filter((project) => project.workspace !== workspace),
      );
      notify(t("Removed {name} from Clover", { name: workspace.name }));
    } else notify(t("This workspace just changed. Try again."), "hint");
  }
  const { importFiles, applyImport } = useImports({
    workspace: w,
    liveWorkspace,
    others,
    history,
    busy: r.busy,
    clearProblems: r.clearProblems,
    switchTo,
    dialogOpen: !!dialog,
    showDialog,
    closeDialog: close,
    hideOverlay,
    notify,
  });

  const [focused, setFocused] = useState(false);
  const touring = dialog?.type === "tour";
  // Reveal run results, interactive input, any newly opened file, and what the
  // tour shows.
  useLayoutEffect(() => {
    setFocused(false);
  }, [w.active, r.busy, side, r.panel, touring]);
  function toggleFocus() {
    // Which editors are visible depends on the new layout.
    relayout(() => setFocused(!focused));
    const current = currentEditor();
    const view = current?.dom.getClientRects().length
      ? current
      : editors.current.created().find((v) => v.dom.getClientRects().length);
    view?.focus();
  }

  // Set while a command edits through the editor, which can only report text.
  const editCause = useRef<Cause>(undefined);
  // Patch the current document. A dialog can stay open while a run delivers
  // outputs, so writing back the copy it opened with would discard them.
  function patchFile(
    id: string,
    patch: (current: Doc) => Doc,
    cause = editCause.current,
  ) {
    if (r.watches.enabled(id))
      r.watches.message(id, t("Source changed. Run to refresh values."));
    const change = cause ? history.because(cause) : setWorkspace;
    change((old) => patchDoc(old, id, patch));
    if (r.busy || r.profile || r.coverage || r.problems.length)
      r.clearProblems();
  }
  const update = (f: Doc) => patchFile(f.id, () => f);
  function changeCells(next: Cell[]) {
    if (file) update(withCells(file, next));
  }
  function onProblem(p: Problem) {
    if (!p.file) {
      r.show("Terminal");
      return;
    }
    const index = cellIndex(p.file);
    const doc = w.files.find((f) =>
      index === undefined ? f.name === p.file : f.id === shownProblems.owner,
    );
    if (!doc) return r.show("Terminal");
    if (s.dock === "Full screen" || narrow) hideTerminal();
    openFromTerminal({
      doc,
      cell: index === undefined ? undefined : doc.cells?.[index]?.id,
      line: p.line,
      col: p.col,
    });
  }
  const shownProblems = useLiveCheck(w, file, s, r);
  // The program whose project settings are on show.
  const program =
    (isRunnable(file) ? file : w.files.find((f) => isRunnable(f)))?.name ?? "";
  // Bars, menus and new files follow the language of the open file.
  const language = file
    ? languageOf(file, w.files)
    : workspaceLanguage(w.files);
  const naming = useNaming({
    language,
    workspace: w,
    setWorkspace,
    because: history.because,
    notify,
    others: others.map((p) => p.workspace),
    file,
    reveal: tree.reveal,
    moveFolder: tree.moveFolder,
    onPathsChange: (changed) => {
      for (const { id } of changed)
        if (r.watches.enabled(id))
          r.watches.message(id, t("Source changed. Run to refresh values."));
      if (r.busy || r.profile || r.coverage || r.problems.length)
        r.clearProblems();
    },
    showDialog,
    openWorkspace: (workspace) => switchTo({ workspace, versions: [] }),
    onDone: (created) => {
      close();
      hideOverlay();
      if (created && !s.setUp && isRunnable(created))
        showDialog({ type: "setup", language: languageOf(created) });
    },
  });
  const run = () => file && r.run(file);
  const runCurrent = () => {
    if (!file?.cells) return run();
    r.run(
      file,
      file.cells.findIndex((c) => c.id === currentId()),
    );
  };
  async function format(id = currentId()) {
    const view = editors.current.get(id);
    if (!view || !file || !isCEditor(file, id))
      return notify(t("Select code first."), "hint");
    try {
      const formatted = await clangFormat(view, {
        indent: s.indent,
        finalNewline: !file.cells,
        cpp: language === "c++",
        apply: (change) => {
          editCause.current = { kind: "formatted" };
          view.dispatch(change);
          editCause.current = undefined;
        },
      });
      if (formatted) notify(t("Formatted with clang-format"));
      else notify(t("Code changed. Format again."), "hint");
    } catch (e) {
      notify(t("Format failed · {problem}", { problem: err(e) }), "error");
    }
  }
  function include(header: string) {
    if (!file || !isCSource(file))
      return notify(t("Select a code file or notebook first."), "hint");
    if (included(file).has(header))
      return notify(t("Header already included."), "hint");
    update(prependLine(file, includeLine(header), selected));
    notify(t("Added {name}", { name: header }));
    hideOverlay();
  }
  async function addLibrary(library: UserLibrary) {
    const remembered = await userLibraries.add(library);
    notify(
      remembered
        ? t("Added {name}. Include it with {line}", {
            name: library.name,
            line: includeLine(library.headers[0]),
          })
        : t(
            "This browser can’t store {name}. You can use it until you close this page.",
            { name: library.name },
          ),
      remembered ? "done" : "error",
    );
    void libraryChecks.check(library);
  }
  // Puts files that belong together in a new folder, and shows them.
  function addFolder(name: string, files: Source[]) {
    const { add, target } = copyFolder(
      w,
      { files: libraryDocs(name, files) },
      name,
      "",
    );
    history.because({ kind: "imported" })(add);
    setSide("Explorer");
    tree.reveal(target);
    return target;
  }
  async function startExampleLibrary(language: Language) {
    const { name, files } = await exampleLibrary(language);
    const folder = addFolder(name, files);
    notify(
      t("Added the folder {folder}. Its README explains each file.", {
        folder,
      }),
    );
  }

  async function openTerminalWindow(onTop: boolean) {
    const result = await terminalWindow.open(onTop);
    if (result === "blocked")
      return notify(
        t(
          "Your browser blocked the window. Allow pop-ups for this site, then try again.",
        ),
        "error",
      );
    if (result === "failed")
      return notify(
        t("Your browser could not keep the window on top."),
        "error",
      );
    if (result === "needs-click") {
      showDialog({ type: "pin-terminal" });
      notify(
        t("Confirm in the main window to keep the terminal on top."),
        "hint",
      );
      return window.focus();
    }
    // So that the terminal is back in its place when the window closes.
    if (!r.panel) r.show("Terminal");
  }

  function print(files: Doc[]) {
    // Markdown has a look of its own, the one of its preview.
    if (files.length === 1 && isMarkdown(files[0]))
      return markdownExport.printMarkdown(files[0]);
    const printable = files.filter(isPrintable);
    if (printable.length) showDialog({ type: "print", files: printable });
    else notify(t("There is no text or code to print here."), "hint");
  }

  // Any C or C++ file, also a header with functions in it.
  const canStop = !!file && !file.cells && isCodeFile(file.name);
  const commands: Commands = {
    ...fileCommands,
    downloadWebPage: markdownExport.downloadWebPage,
    print: (files = file ? [file] : w.files) => print(files),
    printFolder: (folder) => print(filesInside(w, folder)),
    exportFile: () => fileCommands.exportFile(),
    create: naming.create,
    async openTutorial(kind) {
      const name = tutorialNames[kind];
      const existing = w.files.find((f) => f.name === name);
      if (existing) open({ doc: existing });
      hideOverlay();
      if (existing) return;
      const tutorial = await loadTutorial(kind);
      setWorkspace((old) =>
        // A second click can come before the text has arrived.
        old.files.some((f) => f.name === name)
          ? old
          : insertFile(old, tutorial),
      );
    },
    startTour() {
      changeSettings({ welcomed: true });
      showDialog({ type: "tour" });
    },
    renameFolder: naming.renameFolder,
    setAllFolders: tree.setAllFolders,
    pickFiles: () => filePicker.current?.click(),
    open,
    closeTabs: (files) => setWorkspace((old) => closeTabs(old, files)),
    moveTabs: (files, before) =>
      setWorkspace((old) => moveTabs(old, files, before)),
    editAction: (run) => () => {
      const view = currentEditor();
      if (!view) return notify(t("Select an editor first."), "hint");
      view.focus();
      run(view);
    },
    searchEditor,
    renameSymbol: () => symbols.renameSymbol(),
    goToDefinition: () => symbols.goToDefinition(),
    findReferences: () => symbols.findReferences(),
    format: () => void format(),
    run,
    runCurrent,
    debug: () => {
      if (file && !r.busy && isRunnable(file))
        void r.run(file, undefined, "debug");
    },
    step: debug.stopped ? debug.go : undefined,
    toggleBreakpoint() {
      const view = file && editors.current.get(file.id);
      if (view && canStop)
        debug.toggle(
          file.id,
          view.state.doc.lineAt(view.state.selection.main.head).number,
        );
    },
    stop: () => r.stop(),
    showDialog,
    showSettings: (tab = 0) => showDialog({ type: "settings", tab }),
    showSide: setSide,
    toggleSide: (item) => setSide(side === item ? null : item),
    showRepositories() {
      setSide("GitHub");
      // After the panel appears and the menu has given its focus back.
      requestAnimationFrame(() =>
        (
          document.getElementById("find-repository") ??
          document.querySelector<HTMLElement>(".github-panel button")
        )?.focus(),
      );
    },
    searchWorkspace,
    toggleSidebar: () => setSide(side ? null : "Explorer"),
    togglePanel: (panel) => {
      if (terminalView) {
        if (panel) r.show(panel);
        terminalView.focus();
      } else if (panel) r.setPanel(r.panel === panel ? null : panel);
      else r.setPanel(r.panel ? null : "Terminal");
    },
    showPanel: (panel) => {
      r.show(panel);
      terminalView?.focus();
    },
    detachTerminal: terminalWindowAvailable()
      ? () => void openTerminalWindow(false)
      : undefined,
    pinTerminal:
      terminalWindowAvailable() && canStayOnTop()
        ? () => void openTerminalWindow(true)
        : undefined,
    toggleFocus,
    changeSettings,
    copyLink: (workspace = w, target) => linkCopier(workspace, target, notify),
    zoom: (step) => {
      const zoom = changeZoom(s.zoom, step);
      changeSettings({ zoom });
      notify(t("Zoom {zoom}%", { zoom }));
    },
  };
  const menus = applicationMenus(commands, {
    workspace: w,
    file,
    settings: s,
    runner: r,
    hasOthers: others.length > 0,
    hasCode: file?.cells
      ? file.cells.some((c) => c.kind !== "markdown")
      : !!file && !fileViews.View,
    focused,
  });
  const folders = allFolders(w);
  const explorerState = {
    canPaste: fileCommands.canPaste,
    hasFolders: folders.length > 0,
    canCollapse: tree.canCollapse,
    canExpand: tree.canExpand,
  };
  async function signOut() {
    await sync.stopUsingSignIn();
    await signIn.signOut();
  }
  function accountMenu(e: React.MouseEvent, from: "bar" | "panel") {
    if (!account) return;
    const actions = accountActions(
      commands,
      account,
      from,
      signIn.signedIn
        ? {
            chooseRepositories: () =>
              signIn.chooseRepositories("open-repository"),
            signOut: () => void signOut(),
          }
        : undefined,
    );
    if (from === "bar")
      menuBeside("account", actions, e.currentTarget.getBoundingClientRect());
    else menuAt("account", actions, e);
  }
  const explorerActions = (files: Doc[]) =>
    fileActions(commands, files, explorerState);
  function contextMenu(
    e: React.MouseEvent,
    id: "doc" | "explorer" | "terminal",
    items: Action[],
  ) {
    e.preventDefault();
    e.stopPropagation();
    const bounds = e.currentTarget.getBoundingClientRect();
    openMenu(id, items, e.clientX || bounds.left, e.clientY || bounds.bottom, {
      page: viewOf(e.currentTarget),
    });
  }
  useShortcuts({
    dialogOpen: !!dialog,
    terminalView,
    commands,
    closeMenu,
    onEscape: (e) => {
      if (menu) {
        closeMenu();
        menu.view?.focus();
      } else if (focused && !dialog && !e.defaultPrevented && !e.isComposing)
        toggleFocus();
      else if (!dialog) hideOverlay();
    },
    onSave: save.highlight,
    onDownload: (target) => {
      const inExplorer =
        side === "Explorer" && sidebarRef.current?.contains(target);
      if (inExplorer && selection.files.length)
        fileCommands.downloadFiles(selection.files);
      else fileCommands.exportFile();
    },
  });

  // Only point at source that still matches the recorded run.
  const recorded = r.visualization?.file;
  const highlighted =
    r.panel === "Visualizer" && recorded && file && sameSource(recorded, file)
      ? r.visualization?.steps[r.stepIndex]
      : undefined;
  function editor(i = -1): EditorProps {
    const f = file!,
      c = f.cells?.[i],
      id = c?.id ?? f.id;
    return {
      identity: id,
      onDefinition: (offset) => symbols.goToDefinition(id, offset),
      onReferences: (offset) => symbols.findReferences(id, offset),
      onCodeMenu: (view, offset, x, y) => {
        const items = codeActions(view, offset, {
          rename: () => symbols.renameSymbol(id, offset),
          definition: () => symbols.goToDefinition(id, offset),
          references: () => symbols.findReferences(id, offset),
          find: () => searchEditor(view),
          format: () => format(id),
          busy: r.busy,
          symbol: onSymbol(c?.source ?? f.source, offset),
          notify,
        });
        openMenu("code", items, x, y, { view });
      },
      coverage:
        r.panel === "Coverage" && r.coverage?.file.id === f.id
          ? r.coverage.lines.filter((l) => l.cell === i)
          : undefined,
      playbackLine:
        !c && debug.line
          ? debug.line
          : highlighted?.cell === i
            ? highlighted.line
            : undefined,
      breakpoints: canStop ? (debug.marks[f.id] ?? noMarks) : undefined,
      onBreakpoint: (line) => debug.toggle(f.id, line),
      onMoveBreakpoints: (marks) => debug.change(f.id, marks),
      onBreakpointMenu: (line, x, y) => {
        const mark = debug.marks[f.id]?.find((mark) => mark.line === line);
        openMenu(
          "breakpoint",
          [
            {
              label: mark ? t("Remove breakpoint") : t("Add breakpoint"),
              key: "F9",
              do: () => debug.toggle(f.id, line),
            },
            {
              label: mark?.condition
                ? t("Change the condition…")
                : t("Stop only if…"),
              do: () => {
                if (!mark) debug.toggle(f.id, line);
                setCondition(`${f.id}:${line}`);
                setSide("Debugger");
              },
            },
          ],
          x,
          y,
        );
      },
      before: c ? undefined : fileChanges.shown?.before,
      onChangeCounts: fileChanges.setCounts,
      complete: (text, pos, kind) => r.complete(f, i, text, pos, kind),
      completionScope: {
        file: f,
        files: w.files,
        libraries: userLibraries.list,
      },
      text: c?.source ?? f.source,
      name: c
        ? `cell-${i + 1}${languageOf(f) === "c++" ? ".cpp" : ".c"}`
        : f.name,
      settings: s,
      md: f.name.endsWith(".md"),
      problems:
        !c || shownProblems.owner === f.id
          ? shownProblems.problems
          : emptyProblems,
      onSleep: (wake) => editors.current.sleeps(id, wake),
      onReady: (v) => {
        if (v) editors.current.ready(id, v);
        else editors.current.gone(id);
      },
      onFocus: () => {
        select(id);
      },
      onPosition: (a, b) => navigation.setPosition([a, b]),
      onRun: (advance) => {
        r.run(f, c ? i : undefined);
        if (c && advance) {
          if (f.cells?.[i + 1]) navigation.focusCell(f.cells[i + 1].id);
          else addCell.current("code");
        }
      },
      onChange: (text) => {
        if (c && f.cells && text !== c.source) {
          const next = f.cells.with(i, { ...c, source: text });
          changeCells(next);
        } else if (!c && text !== f.source) update({ ...f, source: text });
      },
    };
  }

  const palette = useTheme(s);
  useMotionSpeed(s.motionSpeed);
  useMinimapLook(s.minimapLook);
  useCodeFont(s.codeFont);
  // The next loading screen appears before the settings can be read.
  useEffect(
    () => rememberLook({ ...palette, motion: motionScale(s.motionSpeed) }),
    [palette, s.motionSpeed],
  );
  useEffect(() => {
    document.title = (file ? file.name + " · " : "") + "CLOVER NOTEBOOK";
    const tab = document.querySelector(".tab.current");
    if (tab) reveal(tab);
  }, [file?.name, w.active]);
  // The editor can be behind the terminal's own window. Browsers may ignore
  // this, and then the user switches windows.
  const openFromTerminal = (location: Location) => {
    open(location);
    if (terminalView) window.focus();
  };
  const terminal = (
    <Terminal
      r={r}
      problems={shownProblems.problems}
      s={s}
      onProblem={onProblem}
      addHeaderFolder={(folder) => {
        setWorkspace((old) => {
          const built =
            old.files.find((f) => f.id === shownProblems.owner)?.name ?? "";
          const { include, defines } = projectOptions(old.files, built);
          return changeProject(old, built, {
            include: [...include.filter((other) => other !== folder), folder],
            defines,
          });
        });
        r.clearProblems();
        notify(
          t(
            "Added {folder} to the header folders of this project. Run again.",
            {
              folder,
            },
          ),
        );
      }}
      openSource={(doc) => openFromTerminal({ doc })}
      jumpToAnalysis={(cell, line) => {
        const source = r.coverage?.file ?? r.profile?.file;
        const doc = w.files.find((f) => f.id === source?.id);
        if (doc) openFromTerminal({ doc, cell: doc.cells?.[cell]?.id, line });
      }}
      dock={(dock) => changeSettings({ dock })}
      detach={commands.detachTerminal}
      pin={commands.pinTerminal}
      onTop={terminalWindow.onTop}
      reattach={terminalView && terminalWindow.close}
      notify={notify}
      openMenu={(e, items) => contextMenu(e, "terminal", items)}
      showPlants={(terminalLife) => changeSettings({ terminalLife })}
    />
  );
  const toast = notice && (
    <Notice notice={notice} dismiss={dismissNotice} ref={rise} />
  );
  const menuInTerminal = !!terminalView && menu?.page === terminalView;
  const openedMenu = menu && (
    <Menu
      menu={menu}
      items={
        menu.id === "minimap"
          ? minimapActions(commands, s)
          : (menus[menuButtons[menu.id] ?? (menu.id as MenuName)] ?? menu.items)
      }
      zoom={s.zoom}
      changeZoom={(step) => changeSettings({ zoom: changeZoom(s.zoom, step) })}
      close={closeMenu}
      onDismiss={() => {
        if (selection.selecting) selection.selectAll(false);
      }}
      beforeAction={() => {
        if (menu.id === "explorer") sidebarRef.current?.focus();
      }}
    />
  );
  const appearance = {
    "data-density": s.density,
    "data-ligatures": s.ligatures ? undefined : "off",
    "data-glass": s.liquidGlass ? "liquid" : undefined,
    style: {
      "--font": rem(s.font),
      "--glass-transparency": s.glassTransparency + "%",
    } as React.CSSProperties,
  };
  const layout = (
    <div
      ref={root}
      {...appearance}
      className={focused ? "app focus-view" : "app"}
      onClickCapture={(e) => {
        if (!selection.selecting || dialog) return;
        const target = e.target as Element;
        // Leave selection gestures and the Explorer menu in charge of their own state.
        if (
          target.closest(
            ".file-check, .selection-menu, .file-row .icon, .folder-row",
          )
        )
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
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void importFiles([...e.dataTransfer.files]);
      }}
    >
      <input
        type="file"
        multiple
        hidden
        ref={filePicker}
        onChange={(e) => {
          void importFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      {focused && (
        <IconButton
          className="exit-focus"
          label={t("Exit focus view (Esc)")}
          textLabel={t("Exit focus")}
          onClick={toggleFocus}
        >
          <Minimize />
        </IconButton>
      )}
      <TopBar
        file={file}
        language={language}
        settings={s}
        runner={r}
        menus={menus}
        openMenu={menu?.id}
        menuAt={menuAt}
        commands={commands}
      />
      <div className="workbench">
        <NavigationRail
          key={narrow ? "overlay" : "docked"}
          narrow={narrow}
          side={side}
          select={(item) =>
            item === "Search" && side !== "Search"
              ? searchWorkspace()
              : commands.toggleSide(item)
          }
          shortcuts={() => showDialog({ type: "keys" })}
          nextScheme={themes[s.otherTheme].scheme}
          toggleTheme={() => changeSettings(chooseTheme(s, s.otherTheme))}
          settings={() => commands.showSettings()}
          account={
            account && {
              login: account.login,
              picture: <AccountPicture account={account} />,
              open: (e) => accountMenu(e, "bar"),
            }
          }
        />
        {side && narrow && (
          <div
            className="side-shade"
            ref={fade}
            onClick={() => setSide(null)}
          />
        )}
        {side && (
          <Sidebar
            side={side}
            workspace={w}
            file={file}
            c23={isC23(s.standard)}
            narrow={narrow}
            close={() => setSide(null)}
            open={open}
            create={() => naming.create()}
            createFolder={() => naming.create("New folder")}
            tree={tree}
            explorer={{
              workspaceMenu: (e) =>
                contextMenu(
                  e,
                  "explorer",
                  workspaceActions(commands, w, explorerState),
                ),
              folderMenu: (e, folder) =>
                contextMenu(
                  e,
                  "explorer",
                  folderActions(commands, folder, explorerState),
                ),
              renameFile: (f) => naming.create("Rename file", f),
              renameFolder: naming.renameFolder,
              move: (entry, folder) => {
                // Dropping is quick, so show first what it changes elsewhere.
                if (naming.moveUpdates(entry, folder).length)
                  return showDialog({ type: "move", entry, to: folder });
                const problem = naming.moveEntry(entry, folder);
                if (problem) notify(problem, "error");
              },
            }}
            importFiles={commands.pickFiles}
            sidebarRef={sidebarRef}
            selection={selection}
            onFileKey={fileCommands.onFileKey}
            paste={
              fileCommands.canPaste
                ? () => fileCommands.pasteFiles()
                : undefined
            }
            fileMenu={(e, files) =>
              contextMenu(e, "explorer", explorerActions(files))
            }
            menuOpen={!!menu}
            selectionMenu={(e, files) =>
              menuAt("explorer", explorerActions(files), e)
            }
            switchWorkspace={
              others.length
                ? () => showDialog({ type: "workspaces" })
                : undefined
            }
            renameWorkspace={() => naming.create("Rename workspace")}
            userLibraries={{
              list: userLibraries.list,
              states: libraryChecks.states,
              add: () => showDialog({ type: "add-library" }),
              update: (library) =>
                showDialog({ type: "add-library", update: library }),
              check: (library) => void libraryChecks.check(library),
              copy: (library) => {
                const folder = addFolder(
                  // A folder can't end like a file.
                  library.name.replaceAll(".", "-"),
                  library.files,
                );
                notify(t("Copied to the folder {folder}", { folder }));
              },
              remove: (library) =>
                showDialog({ type: "remove-library", library }),
            }}
            insert={include}
            checkLibraries={(language, header) =>
              showDialog({ type: "library-check", language, header })
            }
            example={(name, text) => {
              setWorkspace((old) =>
                insertFile(old, newDoc(unique(name, w.files, w.folders), text)),
              );
              hideOverlay();
            }}
            history={{
              steps: history.steps,
              saveSnapshot: () => file && fileCommands.snapshot([file]),
              goBack: fileCommands.goBack,
              openCopy: (step) => fileCommands.duplicate([step.file]),
              clear: () => showDialog({ type: "clear" }),
            }}
          >
            {side === "GitHub" && (
              <GitHubPanel
                keys={repositoryKeys}
                signIn={signIn}
                account={account}
                accountMenu={(e) => accountMenu(e, "panel")}
                signOut={signOut}
                newRepository={() => showDialog({ type: "new-repository" })}
                repository={repository}
                list={repositoryList}
                busy={r.busy}
                notify={notify}
                addKey={() => showDialog({ type: "add-key" })}
                showFiles={() => setSide("Explorer")}
                menu={(e, workspace) =>
                  contextMenu(
                    e,
                    "explorer",
                    repositoryActions(commands, workspace, {
                      current: workspace === w,
                      blocked: r.busy || !!repository.opening,
                      show: () =>
                        workspace === w
                          ? setSide("Explorer")
                          : repository.show(workspace),
                      openCopy: () =>
                        void repository.open(workspace.repository!.path, {
                          copy: true,
                        }),
                    }),
                  )
                }
              />
            )}
            {side === "Commit" && (
              <CommitPanel
                repository={repository}
                open={(path, cell, line) => {
                  const doc = w.files.find((f) => f.name === path);
                  if (doc) open({ doc, cell, line });
                }}
                showChange={(change) => void fileChanges.show(change)}
                loading={fileChanges.loading}
                chooseRepository={commands.showRepositories}
                showDialog={showDialog}
              />
            )}
            {side === "Debugger" && (
              <DebuggerPanel
                debug={debug}
                files={w.files}
                start={
                  r.busy || !isRunnable(file) || file?.cells
                    ? undefined
                    : commands.debug
                }
                open={(doc, line) => open({ doc, line })}
                editing={condition}
                edit={setCondition}
              />
            )}
            {side === "Variables" && (
              <Variables
                key={file?.id}
                file={isRunnable(file) ? file : undefined}
                watches={r.watches}
                busy={r.busy}
              />
            )}
          </Sidebar>
        )}
        <main>
          <TabBar
            workspace={w}
            file={file}
            save={save}
            menus={menus}
            menuAt={menuAt}
            fileMenu={(e, files) =>
              contextMenu(e, "doc", fileActions(commands, files))
            }
            commands={commands}
          />
          {w.untrusted && (
            <TrustBar ask={() => showDialog({ type: "trust" })} />
          )}
          {debug.active && (
            <DebugBar
              debug={debug}
              stop={() => r.stop()}
              showPlace={() => {
                const doc = w.files.find(
                  ({ name }) => name === debug.frame?.file,
                );
                if (doc) open({ doc, line: debug.frame?.line });
              }}
            />
          )}
          <div
            className={"content " + (s.dock === "Right" ? "split" : "")}
            onContextMenu={(e) => {
              const map = (e.target as Element).closest(".minimap");
              if (!map) return;
              e.preventDefault();
              // Beside the map, so that every change can be seen on it.
              menuBeside(
                "minimap",
                minimapActions(commands, s),
                map.getBoundingClientRect(),
                e.clientY,
              );
            }}
          >
            {file ? (
              file.cells && fileChanges.shown ? (
                <NotebookChanges
                  key={file.id}
                  file={file}
                  shown={fileChanges.shown}
                  close={fileChanges.hide}
                />
              ) : file.cells ? (
                <Notebook
                  key={file.id}
                  file={file}
                  active={selected}
                  chooseMode={() => showDialog({ type: "execution" })}
                  select={select}
                  change={changeCells}
                  editor={editor}
                  runner={r}
                  revealRef={navigation.revealCell}
                  addRef={addCell}
                  focusCell={navigation.focusCell}
                  notify={notify}
                  minimap={s.minimap}
                />
              ) : (
                <FileContents
                  key={file.id}
                  file={file}
                  files={w.files}
                  views={fileViews}
                  open={open}
                  showText={(line, col) => {
                    fileViews.showText(file);
                    open({ doc: file, line, col });
                  }}
                  download={() => commands.exportFile()}
                  editor={() => (
                    <>
                      {fileChanges.shown && (
                        <ChangesBar
                          shown={fileChanges.shown}
                          counts={fileChanges.counts}
                          view={() => editors.current.get(file.id)}
                          close={fileChanges.hide}
                        />
                      )}
                      {file.name.endsWith(".c") && (
                        <LanguageOffer
                          file={file}
                          newName={cppName(w, file)}
                          rename={() => naming.renameToCpp(file)}
                        />
                      )}
                      <Editor key="editor" {...editor()} />
                    </>
                  )}
                  exportMenu={
                    isMarkdown(file)
                      ? (e) =>
                          menuAt(
                            "export",
                            exportActions(commands, file),
                            e,
                            true,
                          )
                      : undefined
                  }
                />
              )
            ) : (
              <StartPage
                workspace={w}
                language={s.language}
                commands={commands}
              />
            )}
            {r.panel && !terminalView && terminal}
          </div>
        </main>
      </div>
      <StatusBar
        file={file}
        language={language}
        editing={!fileViews.View}
        settings={s}
        runner={r}
        problems={shownProblems.problems}
        position={navigation.position}
        sync={sync.status}
        repository={repository}
        commands={commands}
      />
      {!menuInTerminal && openedMenu}
      {dialog?.type === "references" && (
        <ReferencesDialog
          files={dialog.files}
          target={dialog.target}
          close={close}
          jumpTo={(location) => {
            close();
            if (!dialog.files.every((f) => w.files.includes(f)))
              return notify(
                t("A file changed. Find references again."),
                "hint",
              );
            open(location);
          }}
        />
      )}
      {dialog?.type === "rename-symbol" && (
        <RenameSymbol
          plan={dialog.plan}
          close={close}
          commit={(changed, name) => {
            const current = w.files.filter(isCSource);
            if (
              r.busy ||
              current.length !== dialog.plan.files.length ||
              !current.every((f) => dialog.plan.files.includes(f))
            )
              throw Error(
                t("A file changed. Close this preview and try again."),
              );
            if (changed.length > historyLimit)
              throw Error(
                t(
                  "This changes {count} files, and History can only keep {historyLimit} of them.",
                  { count: changed.length, historyLimit },
                ),
              );
            const cause: Cause = {
              kind: "symbol",
              detail: `${dialog.plan.target.name} → ${name}`,
              keep: true,
            };
            for (const f of changed) patchFile(f.id, () => f, cause);
            close();
          }}
        />
      )}
      {dialog?.type === "import" && (
        <ImportPreview
          batch={dialog.batch}
          workspace={w}
          busy={r.busy}
          close={close}
          apply={(destination) => applyImport(dialog.batch, destination)}
        />
      )}
      {dialog?.type === "workspaces" && (
        <WorkspacesDialog
          current={w}
          others={others}
          busy={r.busy}
          switchTo={switchTo}
          close={close}
        />
      )}
      {dialog?.type === "name" && (
        <NameDialog
          purpose={dialog.purpose}
          initial={dialog.name}
          folder={dialog.folder}
          folders={folders}
          updates={
            dialog.purpose === "Rename file" ||
            dialog.purpose === "Rename folder"
              ? (name) => naming.nameUpdates(dialog, name)
              : undefined
          }
          submit={(name, location, skipped) =>
            naming.submitName(dialog, name, location, skipped)
          }
          close={close}
        />
      )}
      {dialog?.type === "move" && (
        <MoveDialog
          entry={dialog.entry}
          to={dialog.to}
          folders={folders}
          updates={(folder) => naming.moveUpdates(dialog.entry, folder)}
          submit={(folder, skipped) => {
            const problem = naming.moveEntry(dialog.entry, folder, skipped);
            if (!problem) close();
            return problem;
          }}
          close={close}
        />
      )}
      {dialog?.type === "delete" && (
        <DeleteDialog
          files={dialog.files}
          folder={dialog.folder}
          confirm={() => {
            fileCommands.confirmDelete(dialog.files, dialog.folder);
            close();
          }}
          close={close}
        />
      )}
      {dialog?.type === "clear" && (
        <ClearHistoryDialog
          confirm={() => {
            history.clear();
            close();
          }}
          close={close}
        />
      )}
      {dialog?.type === "pin-terminal" && (
        <PinTerminalDialog
          confirm={() => {
            close();
            dismissNotice();
            commands.pinTerminal?.();
          }}
          close={close}
        />
      )}
      {dialog?.type === "settings" && (
        <Preferences
          s={s}
          change={changeSettings}
          close={close}
          start={dialog.tab}
          openSetup={() => showDialog({ type: "setup", language })}
          openProject={() => showDialog({ type: "project" })}
          startTour={commands.startTour}
        />
      )}
      {dialog?.type === "project" && (
        <ProjectDialog
          workspace={w}
          program={program}
          save={(options) =>
            setWorkspace((old) => changeProject(old, program, options))
          }
          openFile={(path) => {
            const doc = w.files.find((f) => f.name === path);
            if (doc) open({ doc });
          }}
          close={close}
        />
      )}
      {dialog?.type === "setup" && (
        <SetupDialog
          settings={s}
          language={dialog.language}
          change={changeSettings}
          close={close}
        />
      )}
      {touring && (
        <Tour
          narrow={narrow}
          side={side}
          showSide={setSide}
          panel={r.panel}
          showPanel={r.setPanel}
          openTutorial={(kind) => {
            close();
            void commands.openTutorial(kind);
          }}
          close={close}
        />
      )}
      {!file && !s.welcomed && (
        <TourInvite
          accept={commands.startTour}
          decline={() => changeSettings({ welcomed: true })}
        />
      )}
      {dialog?.type === "execution" && file?.cells && (
        <ExecutionModeDialog
          file={file}
          close={close}
          change={(mode) => r.restart(file, mode)}
        />
      )}
      {dialog?.type === "palette" && (
        <Palette
          items={[
            ...w.files.map((f) => ({
              label: f.name,
              do: () => open({ doc: f }),
              icon: <FileIcon name={f.name} />,
            })),
            ...Object.values(menus)
              .flat()
              .filter((action) => !action.zoomRow),
            ...paletteActions(commands, s),
          ]}
          close={close}
        />
      )}
      {dialog?.type === "storage" && (
        <StorageDialog
          space={space}
          save={save}
          exportWorkspace={commands.exportWorkspace}
          sync={() => showDialog({ type: "sync" })}
          close={close}
        />
      )}
      {dialog?.type === "sync" && (
        <SyncDialog sync={sync} signIn={signIn} close={close} />
      )}
      {dialog?.type === "add-key" && (
        <AddKeyDialog keys={repositoryKeys} notify={notify} close={close} />
      )}
      {dialog?.type === "new-repository" && (
        <NewRepositoryDialog
          keys={repositoryKeys.all}
          signedIn={signIn.signedIn}
          login={account?.login}
          taken={(repositoryList.found ?? []).map(({ path }) => basename(path))}
          fetcher={signIn.fetcher}
          onCreate={({ path }) => {
            void repository.open(path);
            // It must be there to click on if it can't be opened yet.
            repositoryList.load();
          }}
          onGoToGitHub={() =>
            // Back from there, the new one should be in the list.
            addEventListener("focus", () => repositoryList.load(), {
              once: true,
            })
          }
          close={close}
        />
      )}
      {dialog?.type === "open-link" && (
        <OpenLinkDialog
          link={dialog.link}
          repository={repository}
          signIn={signIn}
          retry={() => void links.openRepository(dialog.link)}
          close={close}
        />
      )}
      {dialog?.type === "trust" && w.untrusted && (
        <TrustDialog
          untrusted={w.untrusted}
          running={!!dialog.run}
          confirm={() => {
            wantedRun.current = dialog.run;
            setWorkspace(trust);
            close();
          }}
          close={close}
        />
      )}
      {dialog?.type === "deleted-file" && (
        <DeletedFileDialog file={dialog.file} close={close} />
      )}
      {dialog?.type === "new-branch" && (
        <NewBranchDialog repository={repository} close={close} />
      )}
      {dialog?.type === "switch-branch" && (
        <SwitchBranchDialog
          repository={repository}
          branch={dialog.branch}
          close={close}
        />
      )}
      {dialog?.type === "remove-repository" && (
        <RemoveRepositoryDialog
          workspace={dialog.workspace}
          confirm={() => {
            close();
            removeRepository(dialog.workspace);
          }}
          close={close}
        />
      )}
      {dialog?.type === "library-check" && (
        <Suspense>
          <LibraryCheck
            header={dialog.header}
            language={dialog.language}
            c23={isC23(s.standard)}
            close={close}
          />
        </Suspense>
      )}
      {dialog?.type === "print" && (
        <Suspense>
          <PrintDialog
            workspace={w}
            chosen={dialog.files}
            settings={s}
            change={(print) => changeSettings({ print })}
            notify={notify}
            close={close}
          />
        </Suspense>
      )}
      {dialog?.type === "add-library" && (
        <Suspense>
          <AddLibraryDialog
            workspace={w}
            libraries={userLibraries.list}
            update={dialog.update}
            keys={repositoryKeys.all}
            repositories={(repositoryList.found ?? []).map(({ path }) => path)}
            fetcher={signIn.fetcher}
            add={(library) => void addLibrary(library)}
            startExample={(language) => void startExampleLibrary(language)}
            close={close}
          />
        </Suspense>
      )}
      {dialog?.type === "remove-library" && (
        <RemoveLibraryDialog
          library={dialog.library}
          files={w.files}
          confirm={() => {
            void userLibraries.remove(dialog.library);
            close();
          }}
          close={close}
        />
      )}
      {dialog?.type === "keys" && <ShortcutsDialog close={close} />}
      {dialog?.type === "about" && <AboutDialog close={close} />}
      {dialog?.type === "news" && <NewsDialog id={dialog.id} close={close} />}
      {dialog?.type === "guide" && (
        <GuideDialog id={dialog.id} commands={commands} close={close} />
      )}
      {dragging && (
        <div className="drop" ref={fade}>
          <BrandMark />
          {t("Drop files to open")}
        </div>
      )}
      {r.busy && !debug.stopped && (
        <button
          className="progress"
          ref={rise}
          onClick={() => commands.showPanel("Terminal")}
        >
          <LoaderCircle className="spin" />
          {r.status}
        </button>
      )}
      {save.showTip && (
        <div className="toast save-tip" role="status" ref={rise}>
          <CloudCheck />{" "}
          {t(
            "Clover saves automatically in this browser. You can keep typing.",
          )}
        </div>
      )}
      {toast}
      {terminalView &&
        createPortal(
          <div className="app" {...appearance}>
            {terminal}
            {menuInTerminal && openedMenu}
            {toast}
          </div>,
          terminalView.document.getElementById("root")!,
        )}
    </div>
  );
  return (
    <ThemePalette value={palette}>
      <TextOnly value={textOnly}>{layout}</TextOnly>
    </ThemePalette>
  );
}
