<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/title-on-dark.svg">
    <img src="docs/brand/title-on-light.svg" alt="CLOVER NOTEBOOK" width="380">
  </picture>
</h1>

CLOVER is a local-first C and C++ workspace for the browser. Edit a C or C++ program or a notebook (`.ccnb` for C, `.cppcnb` for C++), compile it with Clang 22, and run it with interactive standard input. Every version of both languages is included: C90, C99, C11, C17 and C23, and C++98 to C++26. The site serves static files. Source, input, and build results stay in your browser, unless you connect your GitHub account to [sync your workspaces](#sync-between-devices) or [commit to a repository](#open-a-github-repository).

[Open Clover](https://ide.clover-notebook.net/) · [Build and deployment](https://github.com/clover-notebook/website-ide/actions/workflows/pages.yml) · [Notebook format](docs/ccnb.md) · [Releases](https://github.com/clover-notebook/website-ide/releases)

## Try it

- **Start page** — Clover opens here on a first visit, with a few example files in the Explorer. Close every tab to return to your recent files, short guides to Clover, the latest updates and links to the source and credits. **See more** opens an update as a short article with pictures.
- **Notebook tutorial** — Choose **Notebook tutorial** under **Get started** on the start page, or in the **Help** menu. It is a notebook of short examples to run and change: how a cell compares to code in `main`, shared variables, functions, input, and a complete small report. It opens as a file of your own, `getting-started.ccnb`, and choosing it again returns to that file.
- **Guided tour** — A first visit offers a short tour in a small card in the corner. It lights up one part of the window after the other, from the files to the settings, and opens nothing for good. It is optional: start it later under **Get started**, in the **Help** menu or in **Settings**, and leave it at any time with Esc.
- **Source file tutorial** — The same for a normal file, in the same two places: a small C program, `getting-started.c`, whose comments show how to run it, answer its input and find a mistake.
- **Large screens** — Text, icons and panels grow with windows wider than 1600 px, up to 150%, and notebooks use more of the width. The font size in Settings and the browser zoom still work on top of this.
- **Compact view** — Choose **View → Compact view** for smaller icons and tighter spacing. **View → Hide icons** switches to short text labels. Drag the navigation divider right to see full names. Turn off **Compact view** to return to the standard layout. Both commands are also available through **Ctrl+K**.
- **Minimap** — A small colored preview of the whole file sits beside the scrollbar, with TODO, FIXME and BUG in their colors. A notebook has one for all of its cells, outputs and charts. Click it or drag it to move. Right-click it to choose its transparency and size, also under **Settings → Editor**. It hides when the code has little room, and **View → Minimap** turns it off.
- **Code font** — Choose one of nine open source fonts in **Settings → Editor → Code font**: JetBrains Mono, Fira Code, Cascadia Code, Maple Mono, Victor Mono, Geist Mono, IBM Plex Mono, Source Code Pro or Atkinson Hyperlegible Mono. It applies to code, the terminal and outputs. Your browser downloads a font when it is first shown.
- **Zoom** — Choose **View → Zoom** and press **−** or **+** to resize the whole interface from 70% to 200%, code included. Click the percentage to return to 100%, the size Clover picks for your window. Clover remembers the zoom, and it is separate from the browser zoom. When a large zoom leaves little room, the layout switches to the one for small windows. If the menu bar is hidden, use the shortcuts or **Ctrl+K**.
- **Themes** — Open **Settings → Theme** to choose a light theme (Light, Meadow, One Light, Solarized Light, Catppuccin Latte or Rosé Pine Dawn) or a dark one (Dark, Gray, Monokai Soft, Nord, Dracula, One Dark or Solarized Dark), pick an accent and change the background, text and syntax colors. Each theme keeps its own colors, and you can reset one color or all of them. **Toggle theme** in the left rail switches between the light and the dark theme you used last. Until you choose one, Clover starts in Gray if your computer is set to dark and in Light otherwise.
- **Font ligatures** — Turn them on in **Settings → Editor** to draw pairs such as `!=`, `<=` and `->` as one symbol. The code itself does not change.
- **Animation speed** — A slider in **Settings → Theme** goes from very slow to instant. If your system asks for reduced motion, everything is instant.
- **Liquid glass menus** — Menus are thick glass that bends the page behind their edges. **Settings → Theme** has a slider for its transparency with a sample to judge it, and turns it off. It works in Firefox and in browsers based on Chromium. Others show frosted glass.
- **Notebook** — Open `signals.ccnb`, change `amplitude`, and press **Run All**. Click a series in the legend to hide it, hover to inspect samples, or download a PNG.
- **Insert a cell** — Hover between two cells and choose **+ Code** or **+ Markdown**. You can also tab to the buttons. The buttons at the bottom always append a cell.
- **Execution mode** — Choose **Free** (the default) or **Top to bottom** in the notebook toolbar. Press **Ctrl+Enter** to run just the selected cell in Free mode, or start fresh and run through that cell in Top to bottom mode. **Run All** always starts at the top. The mode is saved with each notebook. [How notebook sessions work](docs/ccnb.md#execution-order)
- **Program** — Open `main.c` and press **F8**. The first build fetches about 29 MB of toolchain assets. The IDE verifies them against its build manifest, then caches them when storage is available.
- **Visualize execution** — Open the arrow beside Run and choose **Visualize execution** for a C or C++ file or **Visualize all cells** for a notebook. [Try the factorial example](#execution-visualizer).
- **Input** — `scanf`, `fgets`, and `getchar` wait for input in the terminal. Press Enter to submit a line and Ctrl+D to send EOF. Use Shift+F8 to stop a program.
- **History** — The clock icon on the left lists what happened to your files, newest first: created, edited with the lines added and removed, renamed, moved, formatted, deleted, imported and more. Click a line to go back to that version. The version you had stays in the list, so you can return to it. The copy button on a line opens that version as a separate file. Typing in one file stays one line for two minutes. History keeps the last 20 snapshots and deletions, and up to 60 other lines or 4 MB of them. Save a snapshot before a major edit. Opening or running a file is not listed, because it changes nothing.
- **Files** — Drop files onto the workspace or use **File → Open files**. Press Ctrl+Shift+S to download the current file or choose **File → Export workspace ZIP** for a portable backup. Review ZIP files, skipped paths and naming conflicts before opening them. A new workspace preserves paths and keeps the original files separate. Use **File → Switch workspace** to return. Switching ends live sessions. Editor undo is temporary. Replace overwrites conflicting files. Keep both previews new names but leaves C references unchanged.
- **Languages** — Clover Notebook speaks English, French, Spanish, Italian, German, Portuguese, Russian, Chinese, Japanese, Korean and Arabic. It starts in the language of your browser. Choose another one at the bottom of the start page or in **Settings → Editor**. In Arabic the whole interface runs from right to left, while code, charts and terminal output keep their direction. Messages from Clang, the example programs and the news stay in English. A link can choose the language for someone who has not chosen one yet, such as `?lang=fr`. Each language is downloaded only when it is used.
- **Loading screen** — If loading takes more than a second, for example on a first visit, animated ASCII clovers fill the wait in the colors of your theme. Add `?loading` to the address to see them on purpose.
- **Any file type** — Clover opens every file. C and C++ files, notebooks and Markdown get their own tools. Makefiles (`Makefile`, `.mk`) and CMake files (`CMakeLists.txt`, `.cmake`) get syntax colors from your theme, but Clover does not run them. In a Makefile, the Tab key inserts the real tab that `make` needs. Any other text, such as `.gitignore` or `.py`, opens in the plain editor. Line endings and the text encoding stay as they were. A file that is not text shows its size and a download button. Clover keeps it byte for byte, and programs can read it with `fopen`. A damaged notebook opens as text so that you can repair it. Each file can hold up to 4 MiB.
- **Image viewer** — PNG, JPEG, WebP and BMP images open as pictures, with zoom, fit to window and a checkerboard behind transparent parts. So do PPM, PGM and PBM files, the simplest formats for a C program to write. When one is stored as text, a switch above the picture opens it in the editor. A damaged PPM file says what is wrong with it.
- **JSON tree** — A `.json` file opens as a tree that you can fold, with numbers and text exactly as written in the file. Switch between **Tree** and **Text** above it. Double-click a value, or press Enter on it, to edit it in the text. If the file is not valid JSON, Clover says what is wrong and takes you to the line. Files with more than 300,000 values or 500 levels open as text only.
- **Folders** — Choose **New folder** at the top of Explorer, or right-click a folder, a file or the empty space. Typing `src/list.c` as a new file name creates `src` too. Drag files and folders to move them, or use **Move to…**. Folders come first, and everything is sorted by name. Folders are closed when a workspace opens. The double arrow at the top of Explorer expands all of them, or collapses them if any is open. Both are also in the right-click menu. Drag the edge of the panel to resize it, or double-click it to fit the longest name in the open folders. A ZIP keeps its folders in both directions. For a separate project, choose **File → New workspace**, which starts empty, and return with **File → Switch workspace**.
- **Relative paths** — `#include "../include/list.h"` starts from the file that contains it, and `#include "include/list.h"` also works from the workspace root. Headers in a folder named `include` at the root are found by their short name, `#include "list.h"`. A notebook’s includes start from its own folder. At run time the working directory is the workspace root, so any program can open `data/input.txt` with `fopen("data/input.txt", "r")`.
- **Rename and move** — When you rename or move a file or folder, the window lists the lines in other files that name it, as they will be: `#include` lines, whole file names in quotes such as `fopen("data/input.txt", "r")`, Makefiles, CMake files, scripts, JSON and other project files, and links in Markdown. Clear the checkbox of a line to leave it as it is. A file that moves also keeps reaching the files that it includes. Lines that could mean another file, such as `$(DIR)/list.c`, are listed for you to check. Comments and prose stay as they are. History has the version before.
- **Hex viewer** — A file that is not text opens with its bytes and text side by side. Find text or bytes, go to an offset, select and copy bytes as hex, and read the selected position as each C type, from `int8_t` to `double`, in either byte order.
- **Project settings** — Clover Notebook reads the header folders and defines of a project from its `Makefile` or `CMakeLists.txt`, so `#include "list.h"` finds `lib/list/inc/list.h` like in your own build. **Run**, **Project settings** shows and changes them. [docs/project.md](docs/project.md) says what it can read. When a header is in a folder that the compiler doesn’t know, **Problems** offers to add it.
- **CSV and TSV files** — They open as a table with fixed column names and line numbers. Clover finds the separator and the header row, and you can change both above the table. **Ctrl+F** filters the rows. Click a cell to see its full value and press Ctrl+C to copy it. Choose **Text** to edit the file, or double-click a cell to edit its line. A warning below the table points to rows with missing or extra values and to quotes that are never closed.
- **Arrange tabs** — Drag the tab of an open file to move it. Ctrl/Cmd+click selects several tabs and Shift+click selects a range, starting from the open file. Drag one of them to move them all, or right-click one to close them all, which keeps their files, or for other actions of the group. Press Esc or click elsewhere to clear the selection.
- **Select files** — Hover over a row in Explorer or use Tab to reveal its checkbox. On a touchscreen, tap **Select files**. Check one file to reveal all boxes. Shift+click selects a range and Ctrl/Cmd+click toggles individual files. Open a file normally or click elsewhere in the workspace to clear the selection.
- **Work with a selection** — Right-click a checked row, open its **…** menu or click the selected count to open, copy, duplicate, download, snapshot or delete the group. An unchecked row’s menu acts on that file alone. Paste creates independent copies in the same workspace and selects them. The file clipboard lasts until you reload or close the tab.
- **Documentation comments** — Use `///` for one line or `/** … */` for a block. Clover shows these comments in bold teal in C files, headers and notebook code cells.
- **PDF viewer** — A PDF opens as pages, with zoom, text you can select and copy, links and a search through the whole file (**Ctrl+F**). **Ctrl** and the mouse wheel zoom too. Only the pages near the visible one are drawn, so files with hundreds of pages scroll smoothly. Protected files ask for their password. The viewer is downloaded the first time you open a PDF, about 600 KB, and then works offline. It shows filled-in forms but can’t edit them, and it never runs scripts from a PDF.
- **Markdown files** — A `.md` file opens as a page with the look of GitHub: tables, task lists, alerts, footnotes, emoji and colored code. Choose **Text** above it to edit and **Preview** to return. The **Outline** in the Explorer lists its headings, and a click goes to one. Links to other files open them here, and images come from the workspace. Clover does not load images from other sites, such as build badges, and shows their description instead. Formulas (`$x^2$`, `$$…$$` or a `math` code block) and `mermaid` diagrams are drawn by GitHub’s rules, so what works here works there. In a list, use a `math` code block for a formula on its own lines, because GitHub does not draw `$$` there. A mistake in a formula shows when you point at it, and one in a diagram appears above its text.
- **Print and export code** — **Ctrl+P** or **File → Print or export** opens a window with a preview of the finished pages. It takes one file, the open tabs, all code files or everything, and right-clicking selected files or a folder prints just those. Choose a design (Clover, Simple, Window or Listing), light, dark or black and white, and what to show: line numbers, border, file names, title and date, page numbers, contents and a title page. Save the result as a PDF, print it, or download a web page or pictures (up to 50 pages). Clover remembers the choices. Long lines continue on the next row. Notebooks print their code, notes and text output, and only name their charts and pictures.
- **Print Markdown** — The download button above a Markdown file opens **Print or save as PDF**, **Download Markdown** and **Download as web page**. The first and last are in the File menu too. Pages look like the preview, in light colors: long code lines wrap, and wide formulas and tall diagrams shrink to fit. For a PDF, choose **Save as PDF** in the browser’s print window. The web page is one `.html` file with its images and fonts inside.
- **Libraries** — The boxes icon opens the library picker. Insert a header or open a standalone example. The example runs when you press Run. Press **+** beside **Your libraries** to [add your own](docs/libraries.md).
- **TODO Explorer** — Open the checklist in the left rail. Browse TODO, FIXME and BUG comments grouped by file, filter by tag or text, and click a task to jump to the marker. **How to add a task** at the bottom unfolds to show the comments to write. Only C comments in files, headers and notebook code are indexed. In the code, the words TODO, FIXME and BUG have a background in the same three colors, which stay the same in every theme.

CLOVER autosaves to IndexedDB in the current browser profile. If another tab saves newer work, export your pending changes before reloading. Clearing site data removes local work.

A browser can also delete what a site saved when the computer runs out of space. The first time you change something, Clover asks the browser never to do that. Firefox shows this question, so choose **Allow**. Other browsers decide by themselves. When there is no room for a new save, the last one stays. Clover then removes the downloaded compiler, which it can download again, and tries once more. If that is not enough, it saves your work without the small steps in History. If nothing helps, it says **Not saved · storage is full** above the editor, tries again every 15 seconds and warns before you close the tab. Click that text, or choose **File → Saved work and storage**, to see whether your work is protected and to free space. Browsers rarely say how much room is really left, so the first warning can come only when space has run out.

For a shared computer, download your work and clear the site data when finished.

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
- **Privacy** — Clover refuses a public repository and checks again before every save. Clover can read and write files in the repositories you chose and create new ones when you ask. It can’t delete a repository or change its settings. A small [helper](helper/sign-in.js) completes the sign-in. It stores nothing and never receives your code. The sign-in is kept in this browser until you choose **Sign out**, so do that on a shared computer. To end it everywhere, remove Clover under [Applications](https://github.com/settings/installations) on GitHub.
- **With a key instead** — If you can’t or don’t want to sign in, choose **Use a key instead** and follow the steps in the window.

## Open a GitHub repository

Open **GitHub** in the bar on the left and sign in. The panel lists your repositories, private ones included. Click one to open it as a workspace of its own, or choose **New repository** to create one. Edit and run it like any other workspace, then open **Commit** in the bar on the left, give your changes a title and, if you like, a description, and commit them to the branch. The top of this panel links to the repository on GitHub and names the branch you are on.

- **In Clover and On GitHub** — **In Clover** holds the repositories you opened, with the number of changes you have not committed. Click one to switch to it. The Explorer only shows the workspace you are in. **On GitHub** lists the others, and nothing of them is downloaded until you open one.
- **Removing one** — Choose **Remove from Clover** in the menu beside a repository. This deletes its workspace from this browser, with its History and notebook outputs, and changes nothing on GitHub. If you have changes that are not committed, Clover lists them first.
- **New repository** — It has a name already and is private, so **Create and open** is enough. Under **Advanced options** are a description, the owner, a README, a `.gitignore`, a license and the hash, SHA-1 or SHA-256. For a template or other settings, **Create it on GitHub** opens GitHub’s own page with what you already filled in. If GitHub says that Clover may not create repositories yet, follow the link to accept the new permission.
- **Without an account** — Any public repository opens from its link, under **Advanced options**. GitHub allows about 60 requests an hour from one internet connection, and opening a repository takes a few. You can edit and run the code, but not commit it.
- **Your account** — The panel shows the name and picture of the GitHub account you are connected with. The same picture appears above **Settings** in the bar on the left, with a menu to open your profile, choose repositories or sign out.
- **Choosing repositories** — Clover lists those you let it use on GitHub. Choose **Choose repositories** to add more, also for an organization. Its owner may have to approve this.
- **Key** — You can use a key instead of signing in. Choose **Use a key** under **Advanced options**, create one with the link in the window and choose the repositories you want to edit. A key belongs to one account or organization, chosen under **Resource owner**, so add a second key for a second organization. The key for sync also works for any repository you add to it on GitHub.
- **What changed in a file** — Click a file under **Commit** to see it. New lines are green, changed lines are yellow with the version before in red above them, and removed lines are red. You can keep editing, and the colors follow. The arrows above the code go from change to change, and **Hide changes** returns to the usual view. A notebook shows its cells as one text, without the parts that are the same. A deleted file opens in a window. Clover downloads the committed version from GitHub for this, so you need to be online.
- **Branches** — Clover opens the default branch. Click its name at the top of Commit to see the others, and choose one to switch to it. **New branch** starts one from the files you have here, on GitHub too, and takes your uncommitted changes along.
- **Switching with uncommitted changes** — Clover asks where they go. **Leave** keeps them on their branch: the other branch opens as a second workspace, and choosing the first one again brings you back to them. **Bring** moves them to the other branch, where changes in different lines are combined.
- **What a commit contains** — Every file you added, changed, renamed or deleted since you opened the repository or last committed. Files you did not touch stay byte for byte the same. Notebooks are saved without their outputs once you edit them.
- **Getting changes** — Choose **Get changes** under Commit to bring in what others committed. Changes in different lines are combined, and your own stay uncommitted on top. If the branch has changes you don’t have, Clover asks you to get them before it commits.
- **Conflicts** — If you and someone else changed the same lines, the file shows both versions. Choose **Keep yours**, **Keep GitHub’s** or **Keep both** above them. You can commit once every conflict is solved. For pictures and other files that are not text, GitHub’s version is added next to yours, as `logo-github.png`. If one side deleted a file that the other changed, the changed file stays.
- **Limits** — Up to 1,000 files and 128 MiB. Files over 4 MiB, links, submodules and names that Clover can’t use are listed under Commit and stay on GitHub as they are.
- **Not synced** — A repository’s workspace is not copied to `clover-workspaces`. Changes you have not committed are only in this browser.

## Links that open code

A link can prepare a workspace. Whoever opens it needs no account, and their own workspaces stay as they are.

```text
https://ide.clover-notebook.net/#repo=owner/name
https://ide.clover-notebook.net/#repo=owner/name&branch=main&file=src/main.c
```

- **Copy one** — Open the repository in Clover Notebook, right-click a file or its tab and choose **Copy link**. The menu beside a repository under **GitHub** has one for the repository itself. The link opens what is on GitHub, so commit your changes first.
- **Write one** — `branch` and `file` are optional. Without them, the default branch opens with its `main.c`. Write characters such as `&`, `#` or a space in a name as `%26`, `%23` and `%20`.
- **Which repositories** — Public ones, with the same limits as [without an account](#open-a-github-repository). GitHub allows about 60 requests an hour from one internet connection and opening takes five, so roughly a dozen people on the same network can open one within an hour. People who sign in have a limit of their own.
- **One file** — `#name=plot.c&code=…` opens a single file, with its text as UTF-8 in base64url. The documentation on the website uses this for its examples. The code is in the link itself and is never sent to a server.
- **Safety** — Nothing runs by itself. Code that is not from Clover Notebook opens with a warning, and Clover asks whether you trust it before anything in that workspace runs. Until then it is not synced to your GitHub account either. Every link with code of someone else gets a workspace of its own, with its own question.

What counts as our own code is decided in [official.ts](src/links/official.ts), never by the link: the default branch of a repository that GitHub says belongs to our organization, or an example whose hash is in the list on our website. To check an example, Clover downloads that list from clover-notebook.net. The request is the same for every link and says nothing about the code.

## Workspace

After Run or Build, Clang errors and warnings appear at the end of the relevant line. Hover for all messages there. Toggle inline messages under Settings → Editor. Editing clears old messages.

Clang looks for mistakes shortly after you stop typing and underlines them, in files, headers and notebook cells. It starts with your first edit or run, because the compiler is a large download. A header is checked as a part of a program that includes it. Mistakes of the linker, such as a missing function, only show when you build. Turn it off under **Settings**, **Editor**, **Find mistakes while you type**.

For common printf and scanf format warnings, Clover explains the type or argument mismatch inline. Open Problems for the explanation alongside the original Clang warning. Run → Build only checks the program without executing it. No edits are applied.

| Control | What it does |
| --- | --- |
| Hold Ctrl | See the signature and inline argument names while hovering over a function call or placing the caret inside it. |
| Ctrl+Shift+Space | Show the current signature and highlight the active argument. Settings → Editor → Function parameters offers Hold Ctrl (default), Automatic and Off. |
| Right-click / Shift+F10 | Open code actions in a C file, header or notebook code cell. Shift+right-click keeps the browser menu. |
| Shift+F12 | Find references to the selected name, in every connected file and notebook. Choose a result to jump to it. |
| F2 | Preview a rename of any C name, in every connected file and notebook, with History snapshots on apply. Notebooks use document order. Run All afterwards. |
| F12 / Ctrl or Cmd + click | Go to the C definition, including other cells and workspace globals. Uses a unique declaration if no implementation is available. |
| Ctrl+K | Search files and commands |
| Ctrl+Shift+F | Find text across the workspace |
| Ctrl+F / Ctrl+G | Find and replace in an editor / go to line. In the hex viewer, find / go to offset |
| Ctrl+Space / Ctrl+/ | Complete a word, or a header name after `#include` / toggle a comment |
| Tab / Shift+Tab | Push what follows the caret to the next tab stop, or indent the whole lines of a selection / move the lines back |
| Alt+Shift+F | Format the active C or C++ file or cell with clang-format |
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
| Ctrl/Cmd+P | Print the active file or export it as PDF, web page or pictures |
| Ctrl/Cmd+Shift+S | Download the active file, or the checked files in Explorer (multiple files become one ZIP) |
| Delete in Explorer | Review the checked files and confirm deletion |
| Ctrl+B / Ctrl+backtick | Toggle the sidebar / terminal |
| Alt+Shift+= / Alt+Shift+− / Alt+Shift+0 | Zoom the interface in / out / back to 100% |
| Ctrl+, | Open settings |

Right-click a name and choose **Rename symbol**. It works on variables, parameters, functions, structures, unions, enums and their values, typedefs, fields, labels, `#define` names and macro parameters. For example, renaming the `size` field of one structure leaves the `size` fields of others alone, along with variables called `size`, comments and strings. A structure and its typedef change together when they share a name.

In C++ it also works on classes with their constructors, methods with the ones that override them, namespaces, templates and lambdas. Clang reads your programs for this and checks the result before anything changes, so a new name that would break the code or change its meaning is refused with the reason. A name that the language needs, such as `begin` for a loop over your own class, is refused too.

The rename covers every file that shares the name: a header and the files that include it, or a function and the files that declare it. Separate programs in the same workspace are not affected. The preview lists each line, and Clover refuses a new name that would clash or change what other code means. It also refuses names that come from a library, names built with `##`, and fields it cannot trace to one structure. Text made with `#`, such as `#x` in a macro, prints the new name.

### C++

The name of a file decides its language: `.cpp`, `.cc`, `.cxx` and `.C` are C++, and `.c` is C. The button beside Run, the icons and the status bar follow the open file. When a `.c` file has C++ in it, Clover offers to rename it to `.cpp`. A `.h` file is read as C++ when its contents or the files around it are.

- **Every standard**, from C++98 to C++26, and the GNU variants. The default is C++23, the latest published one. It is a setting apart from the one of C.
- **The C++ standard library** is libc++ 23, with exceptions, RTTI, templates such as `<ranges>` and `<format>`, coroutines and `<filesystem>`. Clover downloads it the first time a program uses C++, about 3 MB. **Standard C++** in the Libraries panel lists its headers with examples and links, and can check each of them.
- **C and C++ together** in one program work. Functions of C need `extern "C"` in the header that C++ includes, and Clover says so when it is missing.
- **The included libraries** all work from C++, each with an example in C++. The switch **C | C++** in the Libraries panel follows the open file. [How this is checked](#included-libraries) [Your own libraries](docs/libraries.md#libraries-in-c) can be in C++ too, such as nlohmann/json or fmt.
- **Notebooks** in C++ are `.cppcnb` files, and those in C are `.ccnb` files. A new notebook asks for its language, and the switch **C | C++** in the notebook toolbar changes it together with the name. Templates, functions and classes with templates go in a **Declarations** cell. [How C++ notebooks differ](docs/ccnb.md#c-notebooks)
- **Exceptions** that nobody catches end the program with their type, their message and the line.
- Completion, the outline, formatting, coverage, the profiler, variables and the visualizer all work. Functions are named with their class, such as `Circle::area`. Functions that the compiler can run by itself (`constexpr`) are not measured, and coroutines only have coverage. The names and namespaces that a standard does not have yet are not offered.

- **Threads** work, with everything around them: `std::jthread`, `std::async`, locks, semaphores, `thread_local` and atomics. They take turns, because a web page has one processor core for a program: whenever a thread waits, sleeps, yields or reads an atomic variable again and again, another one goes on. So threads do not make a calculation faster here, and `hardware_concurrency()` is 1. A deadlock ends the program with a message. Threads that wait for each other need Chrome or Edge 137, Firefox 153, Safari 27 or later.
- `std::stacktrace` names the functions, but not their lines.
- **Time zones** of `<chrono>` come with the official database, so `zoned_time`, `locate_zone` and the leap seconds work without a connection. `current_zone()` is the one of the browser. Dates can also be read from text with `chrono::parse`.
- `<stdbit.h>` and `<stdckdint.h>`, which C++26 takes from C, work in every standard.

Not available on the web: symbolic links, permissions and free space in `<filesystem>`. Files that a program puts in `temp_directory_path()` disappear when it ends. Running C++ needs a browser with WebAssembly exceptions: Chrome or Edge 137, Firefox 131, Safari 18.4 or later.

### Compiler settings

**Compiler settings** offer every version of C: C90 (also called C89), C99, C11, C17 (also called C18), C23 and their GNU variants. The default is C17. Workspaces share the same compiler and interface settings. The C menu shows the ISO publication year beside each standard. In Compiler settings, select an optimization level to see how it affects build time, speed or file size. You can also set arguments and a run timeout. **Strictness** decides how many warnings you see. The first C or C++ file or notebook that you create opens a small window that asks for the standard and the strictness, with an example. **Guided setup** opens it again.

| Strictness | Clang options |
| --- | --- |
| Relaxed (default) | Clang’s own warnings, without two that GCC only gives on request. Close to a default build in VS Code. |
| Balanced | `-Wall` |
| Strict | `-Wall -Wextra` |
| Expert | `-Wall -Wextra -Wpedantic -Wconversion -Wshadow` |

Notebooks leave out warnings about unused and repeated names, because a later cell can use what an earlier one declares.

Clang targets wasm32-wasi. Language mode and library availability are separate. Native system SDKs, arbitrary binaries, OS process creation, and hardware access are outside the target.

**C23 and GNU23** use a newer C library, which Clover Notebook downloads with the first such program, about 0.6 MB. [C23_compat](https://github.com/S-L-A-K-E-R/C23_compat) adds what that library still lacks, and its [documentation](https://github.com/S-L-A-K-E-R/C23_compat/blob/main/docs/README.md) explains what C23 added to each header, with examples. Besides our own checks, the C23 tests of [glibc](https://sourceware.org/glibc/) and [GCC](https://gcc.gnu.org/) run on it, and [their results](https://github.com/S-L-A-K-E-R/C23_compat/blob/main/INDEPENDENT.md) are public. This library also has `setjmp`, `signal`, `clock` and `long double` in `printf`, which C17 and older lack here. Some things of C23 do not work:

- WebAssembly has no rounding modes and does not record floating-point exceptions. The functions of `<fenv.h>` are there and say so.
- The threads of `<threads.h>` take turns, [as in C++](#c), so they do not make a program faster.
- Decimal floating-point types, types such as `_Float32`, `[[unsequenced]]` and `[[reproducible]]`, and storage classes in compound literals are not in Clang 22.
- The functions that C23 makes optional are left out: `totalorder`, `totalordermag`, `getpayload`, `setpayload` and `setpayloadsig`, and the time bases beyond `TIME_UTC`.
- Clang does not know `%w32d` yet. It works, but Clang warns about it.
- `setjmp` needs a browser from 2025 or later.

In C17, include `<stdbool.h>` for `bool`, `true` and `false`, and use `printf("%d", hey)` for a boolean’s numeric value.

Run the file that contains `main`. When a function, class or global variable is defined in another source file, Clover links that file too and lists it in the terminal under **Linked automatically**. **Choose source files** below the output lets you pick the files yourself, until you reload. Clover does not guess when two files define the same name, and never adds a file that has its own `main`. Turn on **Link all source files** to build every C and C++ file together instead. Notebooks build independently. The Run menu also supports building without execution and downloading the linked WebAssembly module. Programs using CLOVER imports need a matching host.

**Terminal settings** control when the panel opens and whether it sits below the editor, docks on the right, floats, or fills the workbench. Drag a dock divider to resize. Choose **New window** in the same menu to move it to a browser window of its own, for example on a second screen. It stays connected: output, input, F8 and Shift+F8 work there. Press its pin, or choose **Window on top** in the menu, to keep it above all other windows. Firefox, Chrome and Edge can do this. Close that window to put the terminal back. It closes with the main window, where the program runs. While the terminal is empty, a few plants grow in it. They make way for output, and only stay on the right side when there is room beside it. Turn them off with **Plants in the empty terminal**, or right-click the terminal and choose **Plant animation**. That menu also copies, pastes and clears. In manual mode use the status bar to answer an input request. On narrow screens the right panel stacks below the editor.

**Virtual files** are isolated to one program run or notebook session. The other workspace files, except notebooks, are readable via `fopen`. New or modified top-level files up to 4 MiB each appear in the terminal's Files panel for download, up to 50 files. They do not overwrite workspace files.

## Variables and expression watches

Click the eye in the left rail. Enable **Capture on Run**, then run a file or a cell. Pin a variable or enter an expression such as `sum / n`, `a[i] + 1` or `count >= 5`. Adding a watch enables capture for this document. Changed values show the previous and current result.

- A successful normal run refreshes the panel from the scope at the end of the last requested notebook step or immediately before returning from `main`. Free mode follows actual execution order. Restarting clears values. Expressions and captures are local to the current tab and close with it.
- Up to 64 visible initialized numeric variables and 32 elements per initialized one-dimensional array are displayed. Pointers, structures and volatile data are skipped. Initialize variables explicitly before using `scanf` to make them eligible.
- Expressions read captured values only. Decimal numbers, parentheses, arithmetic, comparisons and array subscripts are supported. Integer operations use arbitrary precision with division toward zero. Mixed arithmetic uses floating point. The evaluator does not model C casts or fixed-width overflow. Calls and assignments are rejected.
- Capture uses a private instrumented build with the same source-size limit as coverage. For unsupported sources, including local macro definitions and `goto`, Clover skips capture and runs the original source. Disabling capture leaves ordinary runs unchanged.

## Run with checks

The shield beside **Run** turns checks on. A program then stops at its first mistake with memory or numbers, and Problems shows the line, the calls that led there, and where the memory was allocated or freed. Without checks, such a program often seems to work.

It finds:

- reads and writes outside of arrays, variables and memory from `malloc` or `new`, also in functions such as `strcpy`, `sprintf`, `scanf` and `fgets`
- memory that is used after `free`, freed twice, or freed with an address that `malloc` did not return
- variables that are used after the end of their block, and elements that a `std::vector` does not have
- null pointers
- signed integers that overflow, division by zero, shifts by too many bits, and conversions from `double` that don't fit
- functions that end without the value they should return, in C++
- memory that was never freed, once a program has ended. A notebook keeps its memory for the next cell, so it doesn't tell.

It works in C, C++ and notebooks. Programs calculate somewhat slower with checks and are built without optimization. Those that allocate very often are much slower. It does not find variables that are read before they have a value, although memory from `malloc` is filled with `0xBE` so that this shows. Your own libraries and the ones of Clover Notebook run without checks, except for what they do with memory from `malloc` through the C library.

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

Signature help covers direct calls in C files and notebooks. It reads workspace declarations and included headers, plus an offline index generated from the packaged Clang headers, with the functions that C23 added. For 30 sets of headers that Clover cannot compile, such as MPFR, GMP, POSIX, zlib, curl, OpenSSL, SDL2, OpenGL and GSL, it downloads a list of functions once a file includes them. They only help you write: such a program still has to be built elsewhere. Built-in signatures are reference information and may also appear before an include has been added. The compiler determines availability in your selected C standard. Some headers omit argument names. In those cases Clover displays types and common argument roles where known. Macro-generated declarations and indirect calls can be missed.

In C++ the compiler answers instead. It also knows methods, constructors, templates and lambdas, shows the defaults, and lists only the functions of a name that fit the arguments written so far.

## Included libraries

Use **Libraries** to filter by header, keyword or common function name. Standard C lists the 31 ISO headers through C23 with their introduction dates. A check mark means an explicit include is already present. The panel explains why unsupported headers are unavailable. In Free mode an include goes into the selected C cell when possible. In Top to bottom mode it goes into the first C cell. Run the edited cell before using that header elsewhere.

A yellow **Partial** label marks headers with some features that this web build cannot offer. A red **Unavailable** label marks headers that it cannot offer at all. Open the entry to see which ones. **Check libraries** runs a small program in that language for each feature of every library in your browser and lists what works. It only runs when you ask for it.

Each entry links to its documentation: a list of all functions and, where there is one, a guide. Standard C headers open [cppreference](https://en.cppreference.com/w/c/header.html). The [library documentation](https://github.com/clover-notebook/web-ide-libraries/blob/main/docs/README.md) lists the links of all others.

The libraries made for Clover Notebook, such as `plot.h`, are in [clover-libraries](https://github.com/clover-notebook/clover-libraries). They work the same in Code::Blocks, CLion, VS Code, Visual Studio or a terminal: copy the header next to your program. There, charts, pictures and sounds are saved as a web page.

All of them work from C and from C++. **C | C++** at the top of the panel chooses the language of the examples and checks, and follows the open file.

| Header | Available functionality |
| --- | --- |
| Standard C | WASI SDK and libm. C23 adds its new headers and functions, and has signals and non-local jumps, which older C lacks here. Threads work in C23 and take turns. |
| [SDL3/SDL.h](src/headers/SDL.h) | Independent Canvas subset for single-file video examples. One window, default flags and renderer, lines, points, rectangles, frame presentation, ticks and Escape as SDL_EVENT_QUIT. No audio, textures or general input events. |
| [stats.h](https://github.com/clover-notebook/clover-libraries/tree/main/stats) | Clover Stats computes a streaming mean, range, population variance and standard deviation. |
| [stb_ds.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/stb/stb_ds.h) | Dynamic arrays and hash tables. Clover links the implementation automatically unless your source already defines STB_DS_IMPLEMENTATION. |
| [plot.h](https://github.com/clover-notebook/clover-libraries/tree/main/plot) | Line plots, bar charts, histograms and heatmaps. See [Charts, pictures and sound](#charts-pictures-and-sound). |
| [picture.h](https://github.com/clover-notebook/clover-libraries/tree/main/picture) | `show_picture` shows pixels from memory as a picture. |
| [sound.h](https://github.com/clover-notebook/clover-libraries/tree/main/sound) | `play_sound` adds samples from memory as a sound with a player. |
| [stb_image.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/stb/stb_image.h), [stb_image_write.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/stb/stb_image_write.h), [stb_image_resize2.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/stb/stb_image_resize2.h) | stb_image 2.30, stb_image_write 1.16 and stb_image_resize2 2.18. Load, save and resize pictures such as PNG and JPEG. |
| [kann.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/kann/kann.h) | KANN r557. Trains and runs small neural networks. No multi-threaded training. |
| [sqlite3.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/sqlite/sqlite3.h) | SQLite 3.55.0, in memory or in a file. No write-ahead log. |
| [miniaudio.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/miniaudio/miniaudio.h) | miniaudio 0.11.26. Reads WAV, FLAC and MP3 files, mixes, filters and generates sound. It cannot open an audio device: pass the samples to `play_sound`. |
| [tsf.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/tinysoundfont/tsf.h), [tml.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/tinysoundfont/tml.h) | TinySoundFont 0.9 plays instruments from SoundFont files, and TinyMidiLoader 0.7 reads MIDI files. |
| [soundfont.h](https://github.com/clover-notebook/clover-libraries/tree/main/soundfont) | `tsf_load_clover` gives TinySoundFont simple built-in instruments, so no SoundFont file is needed. |
| [kiss_fft.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/kissfft/kiss_fft.h), [kiss_fftr.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/kissfft/kiss_fftr.h) | KISS FFT 131.1.0 for complex and real input. |
| [microui.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/microui/microui.h) | microui 2.02. Windows, buttons, sliders and text boxes. |
| [microui_raylib.h](https://github.com/clover-notebook/clover-libraries/tree/main/microui_raylib) | Draws microui in Clover's raylib window and passes it the mouse and keyboard. |
| [unity.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/unity/unity.h) | Unity 2.7.2 test framework. A failed test runs to its end instead of stopping, but its later checks are skipped, because the web build has no non-local jumps. |
| [cJSON.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/cjson/cJSON.h) | cJSON 1.7.19. A direct include links its implementation automatically. |
| [raymath.h](https://github.com/clover-notebook/web-ide-libraries/blob/main/raymath/raymath.h) | raymath from raylib 5.5, configured for static inline use |
| [raylib.h](src/headers/raylib.h) | CLOVER's independent Canvas implementation of a subset of the Raylib 2D API. Window sizing, primitives, text, frame timing, selected keys, mouse position and buttons. No audio, textures, 3D or full engine. |

The larger libraries are compiled in advance. Clover downloads one the first time a program includes it, between 5 KB and 740 KB, and then keeps it for offline use. Including the header is enough. The usual `#define STB_IMAGE_IMPLEMENTATION` and similar lines are allowed but not needed. If your workspace has its own copy of a header, Clover uses that copy.

### Your own libraries

Press **+** beside **Your libraries** to add a C or C++ library from a folder, a ZIP, a GitHub repository or a folder of the workspace. Clover Notebook finds its headers and code, compiles them once and links them into programs and notebooks that include it. The libraries are kept in the browser, apart from the workspaces, and every workspace can use them. [Add your own C and C++ libraries](docs/libraries.md) explains what a library needs, with an example to copy [in C](examples/library) and [in C++](examples/library-cpp).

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

The Playwright tests open a production build at the root of a local address, like the live site. To use a locally installed Chromium, set `CHROMIUM_PATH` to the executable. Run `npm run example` to regenerate the bundled notebook with real output.

## Hosting

Clover is published with GitHub Pages at [ide.clover-notebook.net](https://ide.clover-notebook.net/). The domain `clover-notebook.net` is registered at OVHcloud, whose DNS zone points this subdomain to GitHub. The custom domain is set under **Settings → Pages** of this repository, so no `CNAME` file is needed.

Clover was at `clover-notebook.github.io/IDE_website/` before. That address no longer works, because this repository was renamed from `IDE_website` and GitHub does not redirect the pages of a renamed repository. A browser that used Clover there can keep opening its offline copy, which no longer gets updates. Browsers keep files separately for each site, so files saved at the old address do not appear at the new one. If Clover still opens at the old address from the browser's offline copy, choose **File → Export workspace ZIP** there, then import the ZIP at the new address with **Open files**. Do not clear the old site's data before you have checked the imported files.

Deploy the contents of `dist/` to a static HTTPS origin, or serve them locally with `npm run preview`. Open the HTTP URL. Workers and offline storage require a web origin. The build uses relative paths and hosts the compiler, JavaScript and fonts together.

For GitHub Pages choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. The [workflow](.github/workflows/pages.yml) runs checks on pull requests, then builds and publishes pushes to `main`. It also supports **Run workflow**. Deployment uses GitHub's Pages environment.

After the service worker installs and one build with network access finishes, cached assets can support offline reload and compilation. Private browsing and storage eviction can affect availability. The compiler runs in a separate worker, and each program gets a fresh worker. The default runtime limit is 30 seconds, suspended during input. WebAssembly memory is limited to 128 MiB and terminal output to 512 KiB per run.

## Source and notices

The C library for C23 comes from [wasi-sysroot-wasm32-wasip1](https://www.npmjs.com/package/wasi-sysroot-wasm32-wasip1), like the one for C++, and from [C23_compat](https://github.com/S-L-A-K-E-R/C23_compat). A build compiles the sources of C23_compat for that library.

The compiler uses [llvm-core](https://www.npmjs.com/package/@wasm-idle/llvm-core) with assets from [clang-wasm](https://www.npmjs.com/package/@live-codes/clang-wasm). The editor uses CodeMirror 6. The WASI adapter extends browser_wasi_shim for live input. Browser builds include generated dependency notices in `third-party/notices.txt`. The third-party C libraries, with their versions, sources and licenses, are in [web-ide-libraries](https://github.com/clover-notebook/web-ide-libraries). Clover downloads them before a build from one fixed commit and checks every file. The Nord, Dracula, One Dark and Solarized palettes are adapted for contrast, and their licenses are in `src/vendor/palettes/`.

## License

CLOVER is available under the [MIT License](LICENSE). Bundled third-party code keeps its own license, as described in [Source and notices](#source-and-notices).
