<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/title-on-dark.svg">
    <img src="docs/brand/title-on-light.svg" alt="CLOVER NOTEBOOK" width="380">
  </picture>
</h1>

CLOVER is a local-first C workspace for the browser. Edit a C program or a `.ccnb` notebook, compile it with Clang 22, and run it with interactive standard input. The site serves static files. Source, input, and build results stay in your browser, unless you connect your GitHub account to [sync your workspaces](#sync-between-devices) or [commit to a repository](#open-a-github-repository).

[Open on GitHub Pages](https://clover-notebook.github.io/IDE_website/) · [Build and deployment](https://github.com/clover-notebook/IDE_website/actions/workflows/pages.yml) · [Notebook format](docs/ccnb.md)

## Try it

- **Start page** — Close every tab to see your recent files, short guides to Clover, the latest updates and links to the source and credits. **See more** opens an update as a short article with pictures.
- **Large screens** — Text, icons and panels grow with windows wider than 1600 px, up to 150%, and notebooks use more of the width. The font size in Settings and the browser zoom still work on top of this.
- **Compact view** — Choose **View → Compact view** for smaller icons and tighter spacing. **View → Hide icons** switches to short text labels. Drag the navigation divider right to see full names. Turn off **Compact view** to return to the standard layout. Both commands are also available through **Ctrl+K**.
- **Minimap** — A small colored preview of the whole file sits beside the scrollbar, with TODO, FIXME and BUG in their colors. A notebook has one for all of its cells, outputs and charts. Click it or drag it to move. Right-click it to choose its transparency and size, also under **Settings → Editor**. It hides when the code has little room, and **View → Minimap** turns it off.
- **Zoom** — Choose **View → Zoom** and press **−** or **+** to resize the whole interface from 70% to 200%, code included. Click the percentage to return to 100%, the size Clover picks for your window. Clover remembers the zoom, and it is separate from the browser zoom. When a large zoom leaves little room, the layout switches to the one for small windows. If the menu bar is hidden, use the shortcuts or **Ctrl+K**.
- **Themes** — Open **Settings → Theme** to choose Light, Dark, Gray, Monokai Soft, Nord, Dracula, One Dark, Solarized Dark or Solarized Light, pick an accent and change the background, text and syntax colors. Each theme keeps its own colors, and you can reset one color or all of them. **Toggle theme** in the left rail switches between the light and the dark theme you used last.
- **Animation speed** — A slider in **Settings → Theme** goes from very slow to instant. If your system asks for reduced motion, everything is instant.
- **Liquid glass menus** — An experiment, off at first: **Settings → Theme** turns menus into thick glass that bends the page behind their edges. It works in Firefox and in browsers based on Chromium. Others show frosted glass.
- **Notebook** — Open `signals.ccnb`, change `amplitude`, and press **Run All**. Click a series in the legend to hide it, hover to inspect samples, or download a PNG.
- **Insert a cell** — Hover between two cells and choose **+ Code** or **+ Markdown**. You can also tab to the buttons. The buttons at the bottom always append a cell.
- **Execution mode** — Choose **Free** (the default) or **Top to bottom** in the notebook toolbar. Press **Ctrl+Enter** to run just the selected cell in Free mode, or start fresh and run through that cell in Top to bottom mode. **Run All** always starts at the top. The mode is saved with each notebook. [How notebook sessions work](docs/ccnb.md#execution-order)
- **Program** — Open `main.c` and press **F8**. The first build fetches about 29 MB of toolchain assets. The IDE verifies them against its build manifest, then caches them when storage is available.
- **Code map** — Choose **Code map** beside the tabs to see functions, calls and variables without running the program. Select a block to trace its inputs and jump to the source. [Explore a map](#code-map)
- **Visual editor** — Open a function as connected blocks or build a program on a blank board. Review the generated source and apply it to the file or a notebook cell. [Work with blocks](#visual-editor)
- **Visualize execution** — Open the arrow beside Run and choose **Visualize execution** for a C file or **Visualize all cells** for a notebook. [Try the factorial example](#execution-visualizer).
- **Input** — `scanf`, `fgets`, and `getchar` wait for input in the terminal. Press Enter to submit a line and Ctrl+D to send EOF. Use Shift+F8 to stop a program.
- **History** — The clock icon on the left lists what happened to your files, newest first: created, edited with the lines added and removed, renamed, moved, formatted, deleted, imported and more. Click a line to go back to that version. The version you had stays in the list, so you can return to it. The copy button on a line opens that version as a separate file. Typing in one file stays one line for two minutes. History keeps the last 20 snapshots and deletions, and up to 60 other lines or 4 MB of them. Save a snapshot before a major edit. Opening or running a file is not listed, because it changes nothing.
- **Files** — Drop files onto the workspace or use **File → Open files**. Press Ctrl+Shift+S to download the current file or choose **File → Export workspace ZIP** for a portable backup. Review ZIP files, skipped paths and naming conflicts before opening them. A new workspace preserves paths and keeps the original files separate. Use **File → Switch workspace** to return. Switching ends live sessions. Editor undo is temporary. Replace overwrites conflicting files. Keep both previews new names but leaves C references unchanged.
- **Loading screen** — If loading takes more than a second, for example on a first visit, animated ASCII clovers fill the wait in the colors of your theme. Add `?loading` to the address to see them on purpose.
- **Any file type** — Clover opens every file. C files, notebooks and Markdown get their own tools. Makefiles (`Makefile`, `.mk`) and CMake files (`CMakeLists.txt`, `.cmake`) get syntax colors from your theme, but Clover does not run them. In a Makefile, the Tab key inserts the real tab that `make` needs. Any other text, such as `.gitignore` or `.py`, opens in the plain editor. Line endings and the text encoding stay as they were. A file that is not text shows its size and a download button. Clover keeps it byte for byte, and programs can read it with `fopen`. A damaged notebook opens as text so that you can repair it. Each file can hold up to 4 MiB.
- **Image viewer** — PNG, JPEG, WebP and BMP images open as pictures, with zoom, fit to window and a checkerboard behind transparent parts. So do PPM, PGM and PBM files, the simplest formats for a C program to write. When one is stored as text, a switch above the picture opens it in the editor. A damaged PPM file says what is wrong with it.
- **JSON tree** — A `.json` file opens as a tree that you can fold, with numbers and text exactly as written in the file. Switch between **Tree** and **Text** above it. Double-click a value, or press Enter on it, to edit it in the text. If the file is not valid JSON, Clover says what is wrong and takes you to the line. Files with more than 300,000 values or 500 levels open as text only.
- **Folders** — Choose **New folder** at the top of Explorer, or right-click a folder, a file or the empty space. Typing `src/list.c` as a new file name creates `src` too. Drag files and folders to move them, or use **Move to…**. Folders come first, and everything is sorted by name. A ZIP keeps its folders in both directions. For a separate project, choose **File → New workspace**, which starts empty, and return with **File → Switch workspace**.
- **Relative paths** — `#include "../include/list.h"` starts from the file that contains it, and `#include "include/list.h"` also works from the workspace root. A notebook’s includes start from its own folder. At run time the working directory is the workspace root, so any program can open `data/input.txt` with `fopen("data/input.txt", "r")`. Moving or renaming does not edit your `#include` lines.
- **Hex viewer** — A file that is not text opens with its bytes and text side by side. Find text or bytes, go to an offset, select and copy bytes as hex, and read the selected position as each C type, from `int8_t` to `double`, in either byte order.
- **CSV and TSV files** — They open as a table with fixed column names and line numbers. Clover finds the separator and the header row, and you can change both above the table. **Ctrl+F** filters the rows. Click a cell to see its full value and press Ctrl+C to copy it. Choose **Text** to edit the file, or double-click a cell to edit its line. A warning below the table points to rows with missing or extra values and to quotes that are never closed.
- **Arrange tabs** — Drag the tab of an open file to move it. Ctrl/Cmd+click selects several tabs and Shift+click selects a range, starting from the open file. Drag one of them to move them all, or right-click one to close them all, which keeps their files, or for other actions of the group. Press Esc or click elsewhere to clear the selection.
- **Select files** — Hover over a row in Explorer or use Tab to reveal its checkbox. On a touchscreen, tap **Select files**. Check one file to reveal all boxes. Shift+click selects a range and Ctrl/Cmd+click toggles individual files. Open a file normally or click elsewhere in the workspace to clear the selection.
- **Work with a selection** — Right-click a checked row, open its **…** menu or click the selected count to open, copy, duplicate, download, snapshot or delete the group. An unchecked row’s menu acts on that file alone. Paste creates independent copies in the same workspace and selects them. The file clipboard lasts until you reload or close the tab.
- **Documentation comments** — Use `///` for one line or `/** … */` for a block. Clover shows these comments in bold teal in C files, headers and notebook code cells.
- **PDF viewer** — A PDF opens as pages, with zoom, text you can select and copy, links and a search through the whole file (**Ctrl+F**). **Ctrl** and the mouse wheel zoom too. Only the pages near the visible one are drawn, so files with hundreds of pages scroll smoothly. Protected files ask for their password. The viewer is downloaded the first time you open a PDF, about 600 KB, and then works offline. It shows filled-in forms but can’t edit them, and it never runs scripts from a PDF.
- **Markdown files** — A `.md` file opens as a page with the look of GitHub: tables, task lists, alerts, footnotes, emoji and colored code. Choose **Text** above it to edit and **Preview** to return. Links to other files open them here, and images come from the workspace. Clover does not load images from other sites, such as build badges, and shows their description instead. Formulas (`$x^2$`, `$$…$$` or a `math` code block) and `mermaid` diagrams are drawn by GitHub’s rules, so what works here works there. In a list, use a `math` code block for a formula on its own lines, because GitHub does not draw `$$` there. A mistake in a formula shows when you point at it, and one in a diagram appears above its text.
- **Libraries** — The boxes icon opens the library picker. Insert a header or open a standalone example. The example runs when you press Run.
- **TODO Explorer** — Open the checklist in the left rail. Browse TODO, FIXME and BUG comments grouped by file, filter by tag or text, and click a task to jump to the marker. **How to add a task** at the bottom unfolds to show the comments to write. Only C comments in files, headers and notebook code are indexed. In the code, the words TODO, FIXME and BUG have a background in the same three colors, which stay the same in every theme.
- **Extensions** — Open the blocks icon on the left. Choose **Download example**, then **Load extension** and pick the downloaded file. Select a few lines and click **Run extension** to preview a change. [Write a local extension](docs/extensions.md)

CLOVER autosaves to IndexedDB in the current browser profile. If another tab saves newer work, export your pending changes before reloading. Clearing site data removes local work. For a shared computer, download your work and clear the site data when finished.

## Sync between devices

Choose **File → Sync with GitHub** or click **GitHub** in the status bar. Clover saves your workspaces in a private repository on your own GitHub account, and your other devices load them from there. The browser talks to GitHub directly, so your code never passes through a server of Clover.

1. **Sign in with GitHub** and approve Clover.
2. **Create the repository.** The link fills in the name `clover-workspaces` and makes it private. You do this once.
3. **Let Clover use it.** Choose **All repositories** or only the ones you want. You also do this once.
4. Choose **Connect**. On your other devices, sign in and connect.

- **When it syncs** — A few seconds after you stop typing, every minute, and when you return to the tab. The status bar shows the state. Without a connection you keep working, and Clover sends the changes later. Only one tab syncs at a time.
- **On a new device** — If you have not changed the example workspace, one of your workspaces replaces it. Find the others in **File → Switch workspace**.
- **If two devices change the same file** — Both versions are kept. Yours keeps its name and GitHub’s version is added next to it, as `main-github.c`. If one device deletes a file that the other edits, the edit is kept. The repository’s commits keep every earlier version.
- **Which files** — Every type, including images and other files that are not text, byte for byte. Files on GitHub larger than 4 MiB, or with a name that Clover can’t use, stay there untouched and are listed in the sync window. If one device has a file where another has a folder of the same name, the file gets a new name.
- **On GitHub** — Each workspace is a folder of ordinary files. You can edit them there too. Clover leaves everything else in the repository alone. Deleting a workspace’s folder on GitHub does not delete the workspace: a connected device saves it again.
- **What stays on the device** — Notebook outputs, History and settings.
- **Privacy** — Clover refuses a public repository and checks again before every save. Clover can only read and write files, and only in the repositories you chose. A small [helper](helper/sign-in.js) completes the sign-in. It stores nothing and never receives your code. The sign-in is kept in this browser until you choose **Sign out**, so do that on a shared computer. Other sites published under the same `github.io` address could read it. To end it everywhere, remove Clover under [Applications](https://github.com/settings/installations) on GitHub.
- **With a key instead** — If you can’t or don’t want to sign in, choose **Use a key instead** and follow the steps in the window.

## Open a GitHub repository

Open **GitHub** in the bar on the left and paste the link of any public repository. It opens as a workspace of its own, without an account. To open your own repositories, private ones included, and to commit, sign in with GitHub. The panel then lists all of them. Click one to open it. Edit and run it like any other workspace, then open **Commit** in the bar on the left, describe your changes and commit them to the branch.

- **In Clover and On GitHub** — **In Clover** holds the repositories you opened, with the number of changes you have not committed. Click one to switch to it. The Explorer only shows the workspace you are in. **On GitHub** lists the others, and nothing of them is downloaded until you open one.
- **Removing one** — Choose **Remove from Clover** in the menu beside a repository. This deletes its workspace from this browser, with its History and notebook outputs, and changes nothing on GitHub. If you have changes that are not committed, Clover lists them first.
- **Without an account** — GitHub allows about 60 requests an hour from one internet connection, and opening a repository takes a few. You can edit and run the code, but not commit it.
- **Choosing repositories** — Clover lists those you let it use on GitHub. Choose **Choose repositories** to add more, also for an organization. Its owner may have to approve this.
- **Key** — You can use a key instead of signing in. Choose **Use a key**, create one with the link in the window and choose the repositories you want to edit. A key belongs to one account or organization, chosen under **Resource owner**, so add a second key for a second organization. The key for sync also works for any repository you add to it on GitHub.
- **What a commit contains** — Every file you added, changed, renamed or deleted since you opened the repository or last committed. Files you did not touch stay byte for byte the same. Notebooks are saved without their outputs once you edit them.
- **Getting changes** — Choose **Get changes** under Commit to bring in what others committed. Changes in different lines are combined, and your own stay uncommitted on top. If the branch has changes you don’t have, Clover asks you to get them before it commits.
- **Conflicts** — If you and someone else changed the same lines, the file shows both versions. Choose **Keep yours**, **Keep GitHub’s** or **Keep both** above them. You can commit once every conflict is solved. For pictures and other files that are not text, GitHub’s version is added next to yours, as `logo-github.png`. If one side deleted a file that the other changed, the changed file stays.
- **Limits** — Up to 1,000 files and 128 MiB. Files over 4 MiB, links, submodules and names that Clover can’t use are listed under Commit and stay on GitHub as they are. Clover opens the default branch.
- **Not synced** — A repository’s workspace is not copied to `clover-workspaces`. Changes you have not committed are only in this browser.

## Workspace

After Run or Build, Clang errors and warnings appear at the end of the relevant line. Hover for all messages there. Toggle inline messages under Settings → Editor. Editing clears old messages.

For common printf and scanf format warnings, Clover explains the type or argument mismatch inline. Open Problems for the explanation alongside the original Clang warning. Run → Build only checks the program without executing it. No edits are applied.

| Control | What it does |
| --- | --- |
| Hold Alt | See the signature and inline argument names while hovering over a call or placing the caret inside it. |
| Ctrl+Shift+Space | Show the current signature and highlight the active argument. Settings → Editor → Function parameters offers Hold Alt (default), Automatic and Off. |
| Right-click / Shift+F10 | Open code actions in a C file, header or notebook code cell. Shift+right-click keeps the browser menu. |
| Enter or Space / Arrow keys on a map block | Inspect the block / move it on the canvas |
| Enter or Space on two visual editor ports | Connect an output to an input or change the order of steps |
| Arrow keys on a block title / Shift+Arrow keys | Move the block / move it farther |
| Ctrl or Cmd+Z / Ctrl or Cmd+Shift+Z on the board | Undo / redo a visual edit. Inside a field, undo acts on the field. |
| Shift+F12 | Find references to the selected name, in every connected file and notebook. Choose a result to jump to it. |
| F2 | Preview a rename of any C name, in every connected file and notebook, with History snapshots on apply. Notebooks use document order. Run All afterwards. |
| F12 / Ctrl or Cmd + click | Go to the C definition, including other cells and workspace globals. Uses a unique declaration if no implementation is available. |
| Ctrl+K | Search files and commands |
| Ctrl+Shift+F | Find text across the workspace |
| Ctrl+F / Ctrl+G | Find and replace in an editor / go to line. In the hex viewer, find / go to offset |
| Ctrl+Space / Ctrl+/ | Complete a word, or a header name after `#include` / toggle a comment |
| Alt+Shift+F | Format the active C file or cell with clang-format |
| F8 / Shift+F8 | Run the program or all cells / stop |
| Ctrl+Enter / Shift+Enter | Run the current cell / run it and advance |
| Ctrl/Cmd+A / Escape in Explorer | Select all files / clear selection |
| Right-click / Shift+F10 in Explorer | Create, rename, move, copy, download or delete files and folders |
| F2 in Explorer | Rename the focused file or folder |
| Right / Left on a folder | Open / close it |
| Ctrl/Cmd+C / Ctrl/Cmd+V in Explorer | Copy selected files / paste copies |
| Ctrl/Cmd+D in Explorer | Duplicate selected files |
| Ctrl/Cmd+Shift+Left / Right on a tab | Move the focused or selected tabs |
| Ctrl/Cmd+S | Highlight the local autosave status without downloading anything |
| Ctrl/Cmd+Shift+S | Download the active file, or the checked files in Explorer (multiple files become one ZIP) |
| Delete in Explorer | Review the checked files and confirm deletion |
| Ctrl+B / Ctrl+backtick | Toggle the sidebar / terminal |
| Alt+Shift+= / Alt+Shift+− / Alt+Shift+0 | Zoom the interface in / out / back to 100% |
| Ctrl+, | Open settings |

Right-click a name and choose **Rename symbol**. It works on variables, parameters, functions, structures, unions, enums and their values, typedefs, fields, labels, `#define` names and macro parameters. For example, renaming the `size` field of one structure leaves the `size` fields of others alone, along with variables called `size`, comments and strings. A structure and its typedef change together when they share a name.

The rename covers every file that shares the name: a header and the files that include it, or a function and the files that declare it. Separate programs in the same workspace are not affected. The preview lists each line, and Clover refuses a new name that would clash or change what other code means. It also refuses names that come from a library, names built with `##`, and fields it cannot trace to one structure. Text made with `#`, such as `#x` in a macro, prints the new name.

**Compiler settings** offer C90, C99, C11, C17 and their GNU variants. The default is C17. Workspaces share the same compiler and interface settings. The C menu shows the ISO publication year beside each standard. In Compiler settings, select an optimization level to see how it affects build time, speed or file size. You can also set extra warnings, arguments and a run timeout. Clang targets wasm32-wasi. Language mode and library availability are separate. Native system SDKs, arbitrary binaries, OS process creation, and hardware access are outside the target.

C23 and GNU23 are marked **Coming soon** until the full library is ready. Workspaces previously set to C23 open in C17, and GNU23 workspaces open in GNU17. Files are unchanged. In C17, include `<stdbool.h>` for `bool`, `true` and `false`, and use `printf("%d", hey)` for a boolean’s numeric value.

Run the `.c` file that contains `main`. When a function or global variable is defined in another `.c` file, Clover links that file too and lists it in the terminal under **Linked automatically**. **Choose C files** below the output lets you pick the files yourself, until you reload. Clover does not guess when two files define the same name, and never adds a file that has its own `main`. Turn on **Link all C files** to build every `.c` file together instead. Notebooks build independently. The Run menu also supports building without execution and downloading the linked WebAssembly module. Programs using CLOVER imports need a matching host.

**Terminal settings** control when the panel opens and whether it sits below the editor, docks on the right, floats, or fills the workbench. Drag a dock divider to resize. Choose **New window** in the same menu to move it to a browser window of its own, for example on a second screen. It stays connected: output, input, F8 and Shift+F8 work there. Press its pin, or choose **Window on top** in the menu, to keep it above all other windows. Firefox, Chrome and Edge can do this. Close that window to put the terminal back. It closes with the main window, where the program runs. In manual mode use the status bar to answer an input request. On narrow screens the right panel stacks below the editor.

**Virtual files** are isolated to one program run or notebook session. The other workspace files, except notebooks, are readable via `fopen`. New or modified top-level files up to 4 MiB each appear in the terminal's Files panel for download, up to 50 files. They do not overwrite workspace files.

## Code map

Open **Code map** beside the tabs, from **Edit** or with **Ctrl+K**. In a C editor, right-click a name and choose **Code map** to start there. The map reads the current edits locally, including referenced workspace headers. **All C files** includes the other `.c` files without changing the build settings. A notebook uses its declarations followed by its code cells in document order, independent of the order you last ran them.

- **Read the arrows.** A solid arrow points from a caller to a function. A dashed arrow shows a use, such as a function reading a global or a cell reusing another cell’s variable. A loop shows recursion. **×2** means two places in the source, even if a loop runs the call many times.
- **Inspect a block.** **IN**, **VAR** and **OUT** show parameters, locals and return expressions. The panel includes adjacent documentation comments and matching library signatures when available. Choose **Connections** to follow callers, inspect arguments and see what uses a result. For example, `int total = score(round, 2)` shows which parameter receives `round` and which receives `2`. **Steps** shows the statements and branches in source order. Select a line link or double-click a name to open the source.
- **Find a symbol.** Search includes variables beyond the first 14 rows on a block. **Focus** shows the selected block and its direct connections. Large diagrams open in this mode automatically. Search and the details panel still cover the whole map.
- **Arrange and export.** Drag the background to pan, scroll or pinch to zoom, or use the controls below the canvas. Drag a variable out of its block to pin it separately and back to unpin it. The details panel also offers **Pin to map**. **Fit diagram** shows the whole layout. **Reset layout** clears manual positions and pins. **SVG** downloads the current diagram, including blocks outside the viewport. The arrangement lasts until you close the map or change the file set. Moving a block never edits code.

The map uses syntax and names. It reads C and C++ source, headers, notebooks and snippets in `.txt` files. Macro expansion, conditional compilation, overload selection and runtime dispatch can affect the real call path. The map labels missing, ambiguous or indirect targets and warns about incomplete syntax. For actual values during a C run, use the [execution visualizer](#execution-visualizer). Maps accept up to 2 MiB of source across the selected files.

## Visual editor

Choose **Edit → Visual editor** or select a function in **Code map** and choose **Edit visually**. In a notebook, select a code or declarations cell. Each board represents one scope, such as a file, function or branch. Use the board selector or **Up one board** to move between them.

To start from scratch, choose **File → New file**, name the file and check **Start with blocks in an empty file**. Add **Main**. To make a program that prints 42, add **Variable**, select the dot beside its value and choose **Operation**. Set the operator to `*` and the two inputs to `6` and `7`. Add **Print number** and choose the variable as its value. **Review code** shows the result before you apply it.

- **Add and connect.** Click a block in the palette or drag it onto the board. Connect a value dot to an input by dragging between them or selecting each in turn. Select an input to see replacement values, including variables and functions in scope. Connecting a variable uses its name. Reusing an expression copies it, so a call used twice runs twice.
- **Control the order.** Connect an arrow to the top of the step that should come next. Use the properties panel to move, duplicate or remove steps, change parameters and reorder list items. Open a branch or loop to edit its body. Dragging a title only changes the layout.
- **Review and apply.** Changes stay in a temporary draft until **Apply to code**. Connect or remove loose values first. **Download code** saves a copy of the generated file or the selected cell. Applying updates only the current source, records the edit in **History** and leaves previous notebook results visible until you run again. Closing or switching back to the map asks before discarding a changed draft. Positions last for the editing session.

Clover generates C by default. Choose a `.cpp`, `.cc`, `.cxx`, `.hpp`, `.hh` or `.hxx` filename for C++ blocks such as namespaces, streams and range loops. Clover’s built-in compiler runs C. Download C++ source to build with a C++ compiler.

The visual editor preserves unrecognized constructs as **Source** or **Expression** blocks. It keeps untouched formatting and comments, and uses the editor’s indentation setting for new code. Renaming a declaration updates direct references it can identify in the draft. Check any raw text, other files and ambiguous calls in the review. The board checks connections and fields. Use your compiler to check types and the complete program.

## Variables and expression watches

Click the eye in the left rail. Enable **Capture on Run**, then run a file or a cell. Pin a variable or enter an expression such as `sum / n`, `a[i] + 1` or `count >= 5`. Adding a watch enables capture for this document. Changed values show the previous and current result.

- A successful normal run refreshes the panel from the scope at the end of the last requested notebook step or immediately before returning from `main`. Free mode follows actual execution order. Restarting clears values. Expressions and captures are local to the current tab and close with it.
- Up to 64 visible initialized numeric variables and 32 elements per initialized one-dimensional array are displayed. Pointers, structures and volatile data are skipped. Initialize variables explicitly before using `scanf` to make them eligible.
- Expressions read captured values only. Decimal numbers, parentheses, arithmetic, comparisons and array subscripts are supported. Integer operations use arbitrary precision with division toward zero. Mixed arithmetic uses floating point. The evaluator does not model C casts or fixed-width overflow. Calls and assignments are rejected.
- Capture uses a private instrumented build with the same source-size limit as coverage. For unsupported sources, including local macro definitions and `goto`, Clover skips capture and runs the original source. Disabling capture leaves ordinary runs unchanged.

## Code coverage

Choose **Run → Run with coverage** for a C file or notebook. The report measures the active source only. It counts function entries, declarations and executable statements, and true/false outcomes for `if`, `while`, `do` and conditional `for` loops. Switch arms count through their statements. Short-circuit operands and ternaries have no separate outcome counters.

Green means reached, red means missed and amber indicates a missing outcome or statement. The line count is the largest hit count on that line. A loop condition usually runs once more than its body. Click a row to jump, filter for gaps, or switch panels to hide the overlay.

Analysis runs a private build in document order without replacing notebook outputs or Free mode history. Ordinary Run stays uninstrumented unless variable capture is enabled. Analysis supports up to 128 KiB of parseable C without conditional compilation. The counter totals are independent of playback limits.

## Execution profiler

Choose **Run → Profile execution**. Click a function to visit its source. Sort by calls, self time (excluding measured callees) or inclusive time (including them). Recursive intervals can overlap in the inclusive column. The share bar uses self time only. The notebook wrapper appears as **Notebook**.

These are instrumented wall-clock measurements in the browser. Input and frame waits are excluded. The code coverage source and session limits apply. Time in library functions and other translation units is attributed to the measured caller. Browser clock resolution and probe overhead can dominate very small functions. A value below one observable clock tick is shown as **< tick**.

## Execution visualizer

Paste this into a C file and choose **Run → Visualize execution**. Step through the loop, then click different calls to `factorial` in the call stack. Each one has its own `n`. Watch the return values as the stack shrinks and the array changes to `{2, 6, 24}`.

```c
int factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

int main(void) {
    int a[] = {2, 3, 4};
    for (int i = 0; i < 3; i++)
        a[i] = factorial(a[i]);
    return 0;
}
```

CLOVER compiles a temporary copy in your browser. Answer input prompts in Terminal as usual. When execution finishes, play the recording, drag the timeline, or step in either direction. The editor highlights the recorded line while the source matches. **After** shows values after the statement. **Loop** marks entry to the loop body. Suspended calls and returning functions show their last observed values. Notebook visualization starts fresh in document order and leaves the current session and cell outputs intact. The recording lives in memory until the next run or reload.

This teaching view covers common C examples in the active file or notebook. It samples up to 16 initialized numeric locals and parameters per step, including the first 12 elements of initialized one-dimensional numeric arrays. Initialize inputs before `scanf` to make them visible. Pointers, structures, globals, library internals, and code in other files are outside the view. Complex declarations, macros and switch bodies can be skipped. Use ordinary Run for unsupported syntax, conditional compilation, or `goto`.

The visualizer accepts up to 128 KiB of C source and limits the added instrumentation to 512 KiB. It shows the 12 innermost calls and records up to 1,500 steps or 64,000 values. A notice flags truncated recordings. The program can still finish and print its output.

## Function parameters

Signature help covers direct calls in C files and notebooks. It reads workspace declarations and included headers, plus an offline index generated from the packaged Clang headers. Built-in signatures are reference information and may also appear before an include has been added. The compiler determines availability in your selected C standard. Some headers omit argument names. In those cases Clover displays types and common argument roles where known. Macro-generated declarations and indirect calls can be missed.

## Included libraries

Use **Libraries** to filter by header, keyword or common function name. Standard C lists the 31 ISO headers through C23 with their introduction dates. A check mark means an explicit include is already present. The panel explains why unsupported headers are unavailable. In Free mode an include goes into the selected C cell when possible. In Top to bottom mode it goes into the first C cell. Run the edited cell before using that header elsewhere.

A yellow **Partial** label marks headers with some features that this web build cannot offer. A red **Unavailable** label marks headers that it cannot offer at all. Open the entry to see which ones. **Check libraries** runs a small C program for each feature of every library in your browser and lists what works. It only runs when you ask for it.

Each entry links to its documentation: a list of all functions and, where there is one, a guide. Standard C headers open [cppreference](https://en.cppreference.com/w/c/header.html). Clover's own libraries are described in the [library documentation](https://github.com/clover-notebook/web-ide-libraries/blob/main/docs/README.md), which also lists the links of all others.

| Header | Available functionality |
| --- | --- |
| Standard C | WASI SDK and libm. The runtime lacks signal emulation, non-local jumps and native threads. C23 additions remain on hold. |
| [SDL3/SDL.h](src/headers/SDL.h) | Independent Canvas subset for single-file video examples. One window, default flags and renderer, lines, points, rectangles, frame presentation, ticks and Escape as SDL_EVENT_QUIT. No audio, textures or general input events. |
| [stats.h](src/headers/stats.h) | Clover Stats computes a streaming mean, range, population variance and standard deviation. |
| [stb_ds.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/stb/stb_ds.h) | Dynamic arrays and hash tables. Clover links the implementation automatically unless your source already defines STB_DS_IMPLEMENTATION. |
| [plot.h](src/headers/plot.h) | Line plots, bar charts, histograms and heatmaps. See [Charts, pictures and sound](#charts-pictures-and-sound). |
| [picture.h](src/headers/picture.h) | `show_picture` shows pixels from memory as a picture. |
| [sound.h](src/headers/sound.h) | `play_sound` adds samples from memory as a sound with a player. |
| [stb_image.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/stb/stb_image.h), [stb_image_write.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/stb/stb_image_write.h), [stb_image_resize2.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/stb/stb_image_resize2.h) | stb_image 2.30, stb_image_write 1.16 and stb_image_resize2 2.18. Load, save and resize pictures such as PNG and JPEG. |
| [kann.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/kann/kann.h) | KANN r557. Trains and runs small neural networks. No multi-threaded training. |
| [sqlite3.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/sqlite/sqlite3.h) | SQLite 3.55.0, in memory or in a file. No write-ahead log. |
| [miniaudio.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/miniaudio/miniaudio.h) | miniaudio 0.11.26. Reads WAV, FLAC and MP3 files, mixes, filters and generates sound. It cannot open an audio device: pass the samples to `play_sound`. |
| [tsf.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/tinysoundfont/tsf.h), [tml.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/tinysoundfont/tml.h) | TinySoundFont 0.9 plays instruments from SoundFont files, and TinyMidiLoader 0.7 reads MIDI files. |
| [soundfont.h](src/headers/soundfont.h) | `tsf_load_clover` gives TinySoundFont simple built-in instruments, so no SoundFont file is needed. |
| [kiss_fft.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/kissfft/kiss_fft.h), [kiss_fftr.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/kissfft/kiss_fftr.h) | KISS FFT 131.1.0 for complex and real input. |
| [microui.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/microui/microui.h) | microui 2.02. Windows, buttons, sliders and text boxes. |
| [microui_raylib.h](src/headers/microui_raylib.h) | Draws microui in Clover's raylib window and passes it the mouse and keyboard. |
| [unity.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/unity/unity.h) | Unity 2.7.2 test framework. A failed test runs to its end instead of stopping, but its later checks are skipped, because the web build has no non-local jumps. |
| [cJSON.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/cjson/cJSON.h) | cJSON 1.7.19. A direct include links its implementation automatically. |
| [raymath.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/raymath/raymath.h) | raymath from raylib 5.5, configured for static inline use |
| [raylib.h](src/headers/raylib.h) | CLOVER's independent Canvas implementation of a subset of the Raylib 2D API. Window sizing, primitives, text, frame timing, selected keys, mouse position and buttons. No audio, textures, 3D or full engine. |

The larger libraries are compiled in advance. Clover downloads one the first time a program includes it, between 5 KB and 740 KB, and then keeps it for offline use. Including the header is enough. The usual `#define STB_IMAGE_IMPLEMENTATION` and similar lines are allowed but not needed. If your workspace has its own copy of a header, Clover uses that copy.

### Charts, pictures and sound

They appear in tabs beside the terminal, or under the cell that made them.

```c
#include "plot.h"

plot("Curve", x, y);                         // a point of a line
plot_bar("2026", "January", 12.5);           // a bar for one label
plot_histogram("Heights", 1.74);             // one value to count
plot_heatmap("Map", values, rows, columns);  // a table of numbers as colors
```

- Data goes to the latest chart. Another kind of data starts another chart, and `plot_chart(title, x_axis, y_axis)` starts one with a title and axis names. `plot_bins(count)` sets the number of histogram bars.
- Point at a chart to read its values. You can enlarge it or save it as a PNG file.
- A cell or program can draw 16 charts with 16 series each. One run can draw 20,000 points and 65,536 heatmap values.
- `show_picture(title, pixels, width, height, channels)` takes gray, gray with alpha, RGB or RGBA bytes, as `stbi_load` returns them. A cell or program can show 24 pictures of up to 4096 × 4096 pixels.
- `play_sound(title, samples, frames, channels, rate)` takes `float` samples from -1 to 1. The first sound plays by itself if the browser allows it. A cell or program can add 24 sounds. Sounds are not saved, so run the program again after a reload.
- To use a photo, SoundFont or MIDI file, import it into the workspace and open it by its name.

Click the Graphics canvas to give it keyboard focus. The Orbit example accepts Escape to exit. Choose a longer timeout for continuous graphics.

## Build and verify

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run build
npx playwright install --with-deps chromium --only-shell
npm run e2e
npm run checks            # full checks, such as every feature of every library
```

The Playwright tests open a production build under `/IDE_website/`. To use a locally installed Chromium, set `CHROMIUM_PATH` to the executable. Run `npm run example` to regenerate the bundled notebook with real output.

### Developer-only C23 preview

Run `npm run build:c23` and `npm run e2e:c23` to test experimental C23 and GNU23 support, including binary output with `%b`. Use `npm run preview -- --outDir dist-c23 --port 4174` to try the preview on a separate local origin. The preview has its own assets and output directory. GitHub Pages publishes only the regular `dist/` build.

## Hosting

The site moved from `s-l-a-k-e-r.github.io/CLOVER_NOTEBOOK/` to [clover-notebook.github.io/IDE_website](https://clover-notebook.github.io/IDE_website/). Browsers keep files separately for each site, so files saved at the old address do not appear at the new one. If the old address still opens in your browser, choose **File → Export workspace ZIP** there, then import the ZIP at the new address with **Open files**. Do not clear the old site's data before you have checked the imported files.

Deploy the contents of `dist/` to a static HTTPS origin, or serve them locally with `npm run preview`. Open the HTTP URL. Workers and offline storage require a web origin. The build uses relative paths and hosts the compiler, JavaScript and fonts together.

For GitHub Pages choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. The [workflow](.github/workflows/pages.yml) runs checks on pull requests, then builds and publishes pushes to `main`. It also supports **Run workflow**. Deployment uses GitHub's Pages environment.

After the service worker installs and one build with network access finishes, cached assets can support offline reload and compilation. Private browsing and storage eviction can affect availability. The compiler runs in a separate worker, and each program gets a fresh worker. The default runtime limit is 30 seconds, suspended during input. WebAssembly memory is limited to 128 MiB and terminal output to 512 KiB per run.

## Source and notices

The isolated C23 preview compiles a [modified WASI libc formatter](src/vendor/wasi-libc/vfprintf.c) from [WASI SDK 33](https://github.com/WebAssembly/wasi-libc/tree/wasi-sdk-33/libc-top-half) with binary output support (`%b` and `%B`). Its [musl license](src/vendor/wasi-libc/COPYRIGHT) is included in the generated notices. When changing the compiler package, verify the private `FILE` layout and formatter configuration against the new sysroot before updating the checksum in `scripts/prepare.mjs`.

The compiler uses [llvm-core](https://www.npmjs.com/package/@wasm-idle/llvm-core) with assets from [clang-wasm](https://www.npmjs.com/package/@live-codes/clang-wasm). The editor uses CodeMirror 6. The WASI adapter extends browser_wasi_shim for live input. Browser builds include generated dependency notices in `third-party/notices.txt`. The third-party C libraries, with their versions, sources and licenses, are in [web-ide-libraries](https://github.com/clover-notebook/web-ide-libraries). Clover downloads them before a build from one fixed commit and checks every file. The Nord, Dracula, One Dark and Solarized palettes are adapted for contrast, and their licenses are in `src/vendor/palettes/`.

## License

CLOVER is available under the [MIT License](LICENSE). Bundled third-party code keeps its own license, as described in [Source and notices](#source-and-notices).
