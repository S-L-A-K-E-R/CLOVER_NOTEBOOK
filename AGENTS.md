# Working on CLOVER NOTEBOOK

These are the instructions for every AI working in this repository, whichever tool you run in (ChatGPT, Codex, Claude or another). Human contributors can follow them too. Read the whole file before your first change.

Celeste owns the project and makes the product decisions. If Celeste's request conflicts with this file, follow the request. If this file describes the code incorrectly, trust the code and correct this file in the same pull request.

## The five rules that matter most

1. **Work on a branch and open a pull request.** Push to `main` only when Celeste asks for it in the current task. Every push to `main` runs the checks and, if they pass, publishes the live website.
2. **Merge your own pull request only if Celeste has allowed it, and only when every check is green on its last commit.** Claude has this permission for all its pull requests. Ask Celeste first about anything bigger, such as the changes listed under [Make a change](#make-a-change), step 2. Never merge someone else’s pull request unless Celeste asks.
3. **Never lose or silently change a user's work.** Their files exist only in their browser. See [Rules the code depends on](#rules-the-code-depends-on).
4. **Never claim something works unless you ran it.** Say which checks you ran, what they returned and what you did not check.
5. **Do what was asked, completely, and nothing unrelated.** Report other problems you find instead of folding them into the same change.

## What Clover is

Clover is a free, open source (MIT) IDE for C and C++ that runs entirely in the browser. It should feel like CLion or VS Code with everything already bundled: open the page, write code, run it. It also has notebooks (`.ccnb` for C, `.cppcnb` for C++).

| Decision                                    | What it means for your work                                                                                                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| For people building real, larger C projects | Prefer features that hold up with many files and long sources.                                                                                                              |
| **Not a learning tool**                     | Do not add lessons, exercises or tutorials, or write interface text for students. Learning will be a separate product.                                                      |
| C and C++, to the same standard             | A feature for one is expected in the other. `cppLanguage` in the code is the parser of both. Ask `src/language.ts` which one a file is, never its extension.                |
| C23 is a normal standard                    | It has a newer C library than C17 and older. What that library lacks comes from C23_compat.                                                                                 |
| Everything is bundled                       | No Clover account and no CDN. The only other sites are GitHub, once the user opens or syncs with it, the helper that signs them in, and our own website, to check an example from a link. Source code goes to GitHub at most. |
| A desktop app in Rust comes later           | Do not start it. Keep logic separate from React and browser APIs where that is natural, so it can be reused.                                                                |

## Set up and check your work

Use Node.js 24, the version CI uses, and npm.

```sh
npm ci            # install the exact locked versions
npm run dev       # development server
npm test          # unit tests, a few seconds
npm run build     # type check and production build into dist/
npm run e2e       # browser tests against dist/, several minutes
npm run checks    # full checks against dist/, such as every library feature
```

- **Always run `npm run build` before `npm run e2e` or `npm run checks`.** Both open the existing `dist/` and do not rebuild it, so without a build you test old code.
- For browser tests, install Chromium once with `npx playwright install --with-deps chromium --only-shell`, or set `CHROMIUM_PATH` to an installed Chromium.
- To run less while you work: `npx playwright test tests/linker.spec.ts`, or add `-g "part of the test name"`.
- To type check alone: `npx tsc --noEmit`. On a fresh clone run `npm test` first, because it generates a file the type check needs.
- There is no linter. Format the files you change with Prettier's default settings (`npx prettier --write <file>`). Some older files are not formatted yet. If formatting one would bury your change in noise, format only your own lines.

CI runs the unit tests, the build, the browser tests and the full checks on every pull request. All must pass. The browser tests run in four groups at the same time, so a test must not depend on another one.

Do not edit or commit generated files. `scripts/prepare.mjs` and `scripts/parameters.mjs` create `libraries/`, `public/toolchain/`, `public/third-party/` and the `*.generated.json` files in `src/editor/`. `src/signals.ccnb` is committed, but regenerate it with `npm run example` instead of editing it.

## Find your way around

| Path                                 | Responsibility                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `src/model.ts`                       | Core types, settings and their defaults, file name rules, reading and writing `.ccnb`     |
| `src/contents.ts`                    | Turns real file bytes into workspace files and back, unchanged                            |
| `src/textFormat.ts`                  | Line endings, byte order mark and encoding of text files                                  |
| `src/json.ts`                        | Reads JSON with exact values and error positions, and lists the rows of its tree          |
| `src/strictness.ts`                  | How many warnings Clang gives: the levels and their options                               |
| `src/language.ts`                    | Which language a file is, by its name and, for `.h`, its contents                         |
| `src/cppHeaders.ts`                  | The headers of the C++ standard library that Clover has, by standard                      |
| `src/notebook.ts`                    | Turns notebook cells into one C program, parses Clang diagnostics                         |
| `src/charts.ts`, `src/media.ts`      | Charts, pictures and sounds made by programs: types, limits and reading saved ones        |
| `src/csv.ts`                         | Reads CSV and TSV text, finds its separator, header and mistakes                          |
| `src/pdf/`                           | Reading and drawing PDFs with PDF.js, and which pages are on screen                       |
| `src/themes.ts`                      | The built-in themes as data. Add a preset here.                                           |
| `src/theme.ts`                       | Switching themes, custom colors and contrast checks                                       |
| `src/codeFonts.ts`                   | The fonts for code. Their styles are in `src/ui/codeFonts.css`.                           |
| `src/i18n/`                          | The languages of the interface: finding a text's translation, and one catalog each        |
| `src/storage.ts`                     | Saves to IndexedDB, snapshots, conflicts between tabs                                     |
| `src/storageSpace.ts`                | How much space the browser gives, making room, and asking it to keep the work             |
| `src/history.ts`                     | The lines of History: what changed, how many are kept, going back to one                  |
| `src/imports.ts`                     | Reads imported files and ZIPs, plans name conflicts                                       |
| `src/libraries.ts`, `src/catalog.ts` | Library examples and the library picker's data                                            |
| `src/documentation.ts`               | Links to the documentation of every library                                               |
| `src/userLibraries/`                 | The user's own libraries: reading, checking and describing them, and which a program uses |
| `src/checks/`, `src/webLimits.ts`    | Checks for every library feature, and what the web build cannot offer                     |
| `src/workspace.ts`                   | Workspace rules without React: tabs, files, folders, name checks, inserting includes      |
| `src/project/`                       | Header folders and defines of a project, from its build file or the user                  |
| `src/references/`                    | What names a renamed or moved file in other files, and the new paths to write there       |
| `src/minimap.ts`                     | The minimap's layout and colored words. `src/ui/Minimap.ts` draws them.                   |
| `src/tutorial/`                      | The two tutorials: a notebook written as one Markdown file, and a C file                  |
| `src/workbench/news/`                | The updates under "What’s new", one file each in `entries/`, and their window             |
| `src/matchItems.ts`                  | Which lines two versions of a text share, for merging and for showing changes             |
| `src/paths.ts`, `src/explorer.ts`    | Paths and include lookup, the Explorer's visible rows                                     |
| `src/App.tsx`                        | Owns the workspace, settings and history, and connects the parts below                    |
| `src/workbench/`                     | The window around the editor: bars, menus, dialogs, shortcuts, autosave, file commands    |
| `src/loading/`                       | The loading screen: ASCII scenes, shown when loading takes over a second                  |
| `src/downloads/`                     | The ASCII pictures that fill up while a repository downloads                              |
| `src/terminalLife/`                  | The ASCII plants in the empty terminal, and how they keep out of the way of output        |
| `src/ui/Brand.tsx`                   | The logos, drawn inline: icon, title and top bar signature                                |
| `src/ui/`                            | React components, each with its own CSS file where needed                                 |
| `src/ui/views/`                      | One module for each type of file that is not shown as text                                |
| `src/editor/`                        | Code intelligence and CodeMirror extensions: symbols, completion, signatures, diagnostics |
| `src/runtime/`                       | Compiling, running, sessions, coverage, profiler, variables, visualizer                   |
| `src/sync/`                          | Syncing with a private repository: GitHub calls, storage format, merging                  |
| `helper/sign-in.js`                  | The one part on a server: exchanges a GitHub sign-in code for a token                     |
| `src/repositories/`                  | Opening a GitHub repository, committing to it, getting changes and merging them           |
| `src/links/`                         | Links that open code: reading and making them, what is official, where the code goes      |
| `src/markdown/`                      | Markdown files as GitHub shows them: HTML, code colors, links, sanitizing                 |
| `src/print/`                         | Printing code: options, dividing files into pages, drawing them, making the finished file |
| `src/headers/`                       | Our small versions of raylib and SDL, which draw on a canvas, and missing C++ headers     |
| `src/vendor/`                        | The licenses of color palettes                                                            |
| `libraries/`                         | All other C libraries, downloaded by `scripts/libraries.mjs`. Never edit or commit it.    |
| `public/sw.js`                       | Offline cache, and terminal input for browsers without JSPI                               |
| `tests/*.test.ts`                    | Unit tests, run directly by Node                                                          |
| `tests/*.spec.ts`                    | Browser tests, run by Playwright                                                          |
| `tests/checks/*.check.ts`            | Full checks of one whole area, run by Playwright with `npm run checks`                    |

**What happens on Run:** `useRunner.ts` prepares the source (`planNotebook` for a notebook) and sends it to `compiler.worker.ts`, which runs Clang and returns WebAssembly. A new `run.worker.ts` then executes it through `execute.ts`, and events come back to `useRunner.ts` for the interface. The message types are all in `runtime/protocol.ts`. When only definitions are missing, `linker.ts` names the source files that have them and `useRunner.ts` builds again with those.

**How C++ works:** the compiler package has a C++ library without exceptions, so `scripts/modern-sysroot.mjs` packs a newer one, from the npm package `wasi-sysroot-wasm32-wasip1`, into `public/toolchain/lib/cpp.zip.bin`, and the C library that goes with it into `c.zip.bin`. The compiler worker downloads both with the first C++ program. `modernToolchain.ts` then points Clang and the linker to it for **every** file of that program, also the C ones, because the two C libraries can't be mixed. C programs before C23 never see it. `scripts/cpp-support.cpp` says which exception ended a program. `scripts/timezones.cpp` reads the time zone database, `tzdata` in web-ide-libraries: for a new version, update it there. `src/headers/cpp/` has what that library lacks, such as `<generator>` and `<stacktrace>`, and `modern-sysroot.mjs` adds it to the library’s own headers. In the editor, `functions.ts` finds functions inside classes and namespaces, `cppSyntax.ts` rewrites the few forms that the parser doesn't know, only for parsing, and `cppWords.ts` offers names of the library with their header, from a list that `scripts/cpp-names.mjs` makes. For the analysis tools, `cppProbes.ts` has what differs from C. In Node, C++ programs need `--experimental-wasm-exnref`.

**How the libraries work in C and C++:** `catalogOf(language)` gives the Libraries panel its list, with the examples of `src/libraries.ts` for C and of `src/cppExamples.ts` for C++. The checks in `src/checks/c/` run in both languages, so write them to be valid in both. What only C++ has goes in `src/checks/cpp/`. The compiler worker marks the bundled headers as system headers, so that people don't see warnings they can't act on.

**How the C++ standard library is checked:** `src/cppHeaders.ts` lists its headers for the panel, `src/checks/cpp/std/` has one file of checks for each, and a unit test finds names that no check uses. A check that needs another standard starts with `// standard: c++26`. Headers from C, such as `<cstdio>`, use the checks of C.

**How threads work:** only programs in C23 and C++ have them. `scripts/threads.cpp` is linked into each and decides whose turn it is. It replaces what the C library lacks, such as `pthread_create`, and changes thread where a program waits, sleeps, yields or keeps reading an atomic variable (`__clover/spin.h`). `src/runtime/threads.ts` leaves a thread in the middle and goes on with it later, through JSPI. Without JSPI a new thread runs to its end inside the one that waits, and a program that needs more ends with a message. The variables that the C library keeps for a thread are changed by hand at every turn. Try changes in Firefox too: it stops at mistakes that Chromium lets through.

**How runs with checks work:** Clang adds a question before every use of memory (address sanitizer) and to risky calculations (undefined behavior sanitizer). It has no runtime for WebAssembly, so `scripts/memory-checks.c` is ours: the map of memory, `malloc` with room around each block, the search for leaks, and checked versions of functions of the C library. `checkedBuild.ts` has the options of Clang and the linker, whose addresses must agree with that file. `mistakes.ts` explains what was found, and `debugLines.ts` turns the addresses in a browser's stack into lines. A correct program must never be stopped: after a change, run all library checks once with `checked: true` in both places of `src/checks/browser.ts`.

**How C23 works:** C23 programs use the newer C library that C++ uses, because the one in the compiler package lacks much of it. `scripts/modern-sysroot.mjs` packs it as `c.zip.bin`, with what [C23_compat](https://github.com/S-L-A-K-E-R/C23_compat) adds: its headers as they are, and its sources compiled for this library, whose `int_fast16_t` differs from the one it was made for. Fix a function of C23 there, not here, make a release and update the package. The parser of the editor is made for C++, so `cSyntax.ts` rewrites forms such as `typeof(x)` for it, only for parsing, as `cppSyntax.ts` does. `src/checks/c23/` has a check for everything that C23 added, the checks in `src/checks/c/` run in C23 too, and `// removed: c23` marks what it no longer has. `scripts/c23-implementation.mjs` lets the C23 tests of glibc and GCC run on it: after a change of the compiler or of a C library, run `pnpm independent` in C23_compat with it, as the file says.

**How a program ends:** `runtime/ending.ts` ends it with a trap for `exit()` and for errors of the page, because C++ would catch a JavaScript error like an exception of its own. `runtime/wasiFixes.ts` corrects mistakes of the WASI package. `runtime/fileFacts.ts` keeps what that package leaves out about files: their times and how many names they have. Programs find a folder for temporary files in `TMPDIR`, which is not part of the workspace. `scripts/temporary-files.c` uses it for `tmpfile` and `tmpnam`, which the C library of C23 and C++ lacks.

**How C++ notebooks work:** the name decides, `.cppcnb`, as `languageOf` says. `Doc.language` is only for the first ones, `.ccnb` files that name C++ inside. Rename with `renameDoc`, which keeps both in step. `planNotebook` makes a C++ program of the cells. In Free mode it ends the last step before the objects are destroyed (`livesOn`), and `SessionRun.hidden` drops what they print then.

**How large libraries work:** `scripts/native-libraries.mjs` compiles them once, before a build, into `public/toolchain/lib/`. `nativeLibraries.ts` decides which ones a program includes, and the compiler worker downloads and links only those. The compiled files stay in `.cache/`, so only a library that changed is compiled again.

**Where the C libraries are:** in [web-ide-libraries](https://github.com/clover-notebook/web-ide-libraries), so that this repository stays small. `scripts/libraries.mjs` downloads them into `libraries/` before the tests and a build, from one fixed commit, and checks every file. Later runs use the files that are there, also offline.

**Where the libraries made for Clover Notebook are:** `plot.h`, `picture.h`, `sound.h`, `stats.h`, `soundfont.h` and `microui_raylib.h` are in [clover-libraries](https://github.com/clover-notebook/clover-libraries), with their documentation, and are downloaded in the same way into `libraries/clover/`. People use the same files in every other C and C++ program, so never change or replace them here. Programs built in Clover Notebook define `CLOVER_NOTEBOOK`, and only then do these headers call the functions of `execute.ts`. Elsewhere they save a web page.

**How project settings work:** `projectOptions.ts` is the entry point. It says for a program where its headers are and which macros it gets: `makefile.ts` and `cmake.ts` read the build files without running anything, and the user's own settings in `clover-project.json` win. [docs/project.md](docs/project.md) describes both. Anything that looks up a header of the workspace passes `includeFolders` to `resolveInclude`, so that the editor finds the same file as Clang. A build file that can't be read for certain must add nothing: leave a define out rather than guess.

**How the user's own libraries work:** `read.ts` turns a folder of files into a `UserLibrary`, which says what to compile and what programs can include. Each is one record in IndexedDB, outside the workspaces. For a run, `use.ts` finds the libraries that the program reaches, and `runtime/userLibraries.ts` compiles them in a folder of their own and keeps the compiled files in the browser's cache. [docs/libraries.md](docs/libraries.md) describes the format for users, and `examples/library/` and `examples/library-cpp/` are the examples that the app also offers. Keep them all in step. A C++ file of a library is compiled in the standard that its files need (`neededCpp` in `read.ts`), not in the one of the program.

**How charts, pictures and sound work:** `execute.ts` provides the functions of `plot.h`, `picture.h` and `sound.h`. `chartRecorder.ts` and `mediaRecorder.ts` check and collect the data, and `Plot.tsx` and `Media.tsx` show it.

**How long notebooks stay fast:** `Editor.tsx` creates the editor of a cell when the cell comes near the screen (`nearView.ts`). Until then `SleepingCode.ts` shows its code as plain text of exactly the same size, so keep `sleepingCode.css` in step with the editor's styles. `editors.current.get(id)` creates a missing editor at once, so commands work on every cell. Every key press renders the notebook, so parts with many elements, such as `CellTools`, are memoized.

**How formulas and diagrams in Markdown work:** `math.ts` finds formulas by GitHub's rules, which `tests/markdown/math.md` records, and `formulas.ts` draws them with KaTeX. `diagrams.ts` has Mermaid draw in a worker and shows the result only as an image, so that a file can't run scripts. Keep it that way. Browsers download both on first use: `vite.config.ts` puts such code in `assets/on-demand/`, which `public/sw.js` keeps for offline use only once it was used.

**How Markdown is printed and exported:** `standalonePage.ts` makes one HTML document with its images, styles and fonts inside. `src/ui/printPage.ts` prints it from a hidden frame, and `paper.css` fits it to pages. When you change how the preview looks, check a PDF too, in Chromium and Firefox.

**How printing code works:** `sections.ts` reads files into lines and `pages.ts` divides them into pages by counting characters, without a browser. `draw.ts` turns one page at a time into HTML for `sheet.css`, so `PagePreview.tsx` only creates the visible ones, also for thousands of pages. `output.ts` uses the same HTML for the printer, the web page and the pictures. The heights in `pages.ts` and `sheet.css` must agree. To add a design, list it in `options.ts` and add its styles and its thumbnail in `PrintDialog.tsx`.

**How the PDF viewer stays light:** `src/pdf/document.ts` is the only module that loads PDF.js. Import it only with `import()`, once a PDF is opened. PDF.js reads and draws in two workers, and `views/pdf.tsx` keeps only the pages near the visible one.

**How function parameters are found:** `signatures.ts` combines three sources: the libraries that Clover includes (`parameters.generated.json`, where names that only C23 has are apart, because older programs can use them), lists for libraries that it cannot compile, and the headers of the project, which win. The lists come from `signatures/` in web-ide-libraries, whose README says how to add one. `librarySignatures.ts` downloads a list once a file includes its header, so they add nothing to the start. In C++, `overloads.ts` asks Clang at the start of each argument, because only Clang knows which functions of a name fit.

**How Clang answers the editor:** `ask` in `compiler.worker.ts` has it look at a program without building it. `precompiled.ts` lets it read the headers of the C++ library only once, which is most of the time.

**How mistakes show while typing:** `useLiveCheck.ts` asks for them after a pause and decides whether those of the last build or these are on show. `editor/liveCheck.ts` picks the program to check: a notebook in the order its cells ran, or for a header a program that includes it. The worker answers with the same warnings as a build. A run always goes first.

**How links that open code work:** everything is after the `#`, so it never reaches a server. `link.ts` reads and makes the links, `useLinks.ts` opens them, and `place.ts` keeps single files in workspaces of their own. Code that isn't ours sets `Workspace.untrusted`, and `run` in `useRunner.ts`, which every way to run something passes, asks first. `official.ts` decides what is ours. Never let a link, a name or anything else that a stranger can write take part in that decision, and treat any doubt as not ours. A copy or another branch of untrusted code is untrusted too.

**How changes since a commit are shown:** a click in the Commit panel reaches `useFileChanges.ts`, which gets the committed version by its hash (`readCommitted` in `useRepository.ts`). `editor/changes.ts` marks the differences in the normal editor with `@codemirror/merge`, and `compareText.ts` finds them line by line first, because the library's own comparison gives up on long files. A notebook is compared as one Markdown text (`repositories/compare.ts`) that can't be edited.

**How Rename, Go to definition and Find references work:** `symbols.ts` is the entry point. `symbolIndex.ts` reads each program, meaning a `.c` file or notebook with the workspace headers it includes. `expand.ts` expands macros while keeping where each token was written, and `cParser.ts` works out what every name refers to, including the structure a field belongs to. When a name's meaning is unclear, refuse the rename instead of guessing.

**How other files follow a rename or a move:** `references/mentions.ts` finds the paths written in a file, by its type, and `references/update.ts` works out which file each one means, before and after, and how to write it now. It takes two workspaces, so every way to rename or move can use it through `changePaths` in `useNaming.ts`. An `#include` must reach the same file afterwards, which a unit test checks with random moves. When several files could be meant, the user decides.

**How rename and references work in C++:** `clangSymbols.ts` asks Clang instead, for every program that has C++ or shares a header with it. `clangTree.ts` reads what Clang prints about a program. Where that leaves a name open, Clang reads the program again with other names in it, and its complaints tell what the name belongs to. A rename is only offered if the program means the same afterwards, which comparing both trees shows. To test a change, rename every name of real programs.

**How the languages work:** the English text in the code is also the key of its translations, `src/i18n/catalogs/*.json`. `load.ts` downloads the catalog of the language in use, and a text without a translation shows in English. `scripts/two-way-css.ts` turns left and right around in our stylesheets for languages written from right to left, and `src/ui/direction.css` keeps code, charts and the brand as they are.

Keep `src/App.tsx` for shared state and connections. Do not add new features inside it: put them in their own module and connect them there. For a new menu item, shortcut or toolbar button, add the action to `Commands` in `src/workbench/types.ts`, then offer it from `menus.tsx` or `useShortcuts.ts`.

User-facing behavior is described in [README.md](README.md) and the notebook format in [docs/ccnb.md](docs/ccnb.md).

**How the loading screen works:** `scripts/loading-screen.ts` builds `src/loading/start.ts` on its own and writes it into `index.html`, so it runs before the app is downloaded. Keep it small and never import app code there. After one second it draws a random scene from `src/loading/scenes/`, and it leaves when `#root` gets its first content. Open `?loading` to see it on purpose, or `?loading=meadow` for one scene. To add a scene, write a module there and list it in `scenes.ts`. The pictures of a download (`src/downloads/designs/`, shown by `src/ui/DownloadBar.tsx`) are drawn with the same grid and painter, and are added the same way in `designs.ts`. So are the plants of the empty terminal (`src/terminalLife/scenes/`, shown by `src/ui/TerminalLife.tsx`): keep their main part near the right edge, the only side left once there is output.

The start page, shown when no tab is open, is `src/workbench/StartPage.tsx`. Its guides are in `guides.tsx` beside it and explain Clover only, not C. When a pull request adds a feature worth announcing, add an update as described below, and correct any guide it makes wrong.

The **Notebook tutorial** there opens a notebook made from `src/tutorial/getting-started.md`. It explains how notebooks work, not the C language. Blocks that start with ` ```c cell ` or ` ```c declarations ` become cells that run, and other blocks stay in the notes. `tests/tutorial.spec.ts` runs all of it, so update its expected results with it. Its translations in `src/tutorial/translations/` have only the text, with an `@` for each block of code. Change them too.

The **Source file tutorial** beside it opens `src/tutorial/getting-started.c`, a program whose comments show how to run it. `translations/program/` has only the texts of its comments, with an `@` between them.

The **setup window** in `src/workbench/setup/` opens after the first new program or notebook. The warnings in its example are Clang’s own words, and `tests/strictness.test.ts` compiles it at every level, so change `sample.ts` with it. In a browser test that creates a program, call `skipSetup(page)` from `tests/examples.ts`.

The **guided tour** in `src/workbench/tour/` lights up parts of the window, and `TourInvite.tsx` offers it once on a first visit (`Settings.welcomed`). Its stops are in `steps.tsx`, with the CSS selectors of what they show. When you move or rename such a part, or add one that everyone needs, change its stop too. `tests/tour.spec.ts` fails if a stop shows nothing.

Only the two tutorials are blue in every theme, because they open a new file for people who are lost. The class `tutorial` (`src/workbench/tutorial.css`) does that. The guides keep the accent color.

**Announce an update** with one new file in `src/workbench/news/entries/`, named like `2026-12-23-0143-glass.tsx` after the date, time and feature. Copy a recent one. There is no shared list to edit, so updates in different pull requests do not conflict. Keep it clear, concise and visual:

- A title, one or two sentences for the start page, and up to three short details for its article.
- Its own small banner, drawn with `<Banner>` and `<Lines>` in one color of the theme. Make it unlike the recent ones.
- If it helps, a screenshot of the published look: a WebP file of 1200 × 750 pixels and at most 80 KB beside the entry. It loads only when someone scrolls to it, and is left out of the offline cache.

The home page, [clover-notebook.net](https://clover-notebook.net/), shows the same updates: `scripts/news-list.ts` writes them into `updates.json` in every build, and the page reads that file from the published IDE. So an update needs nothing else there. The home page has its own copy of `banner.css` and of the styles for `a`, `b`, `code` and `kbd`: when a banner needs a new class or color, or the text another tag, add it to `site/news.css` in [website-homepage](https://github.com/clover-notebook/website-homepage) too.

## Rules the code depends on

Breaking one of these can pass a quick check and still harm users.

### User data

- **Existing workspaces must keep opening.** Do not rename the IndexedDB database, store or keys. If you change a stored shape, load the old one too and add a test for it.
- **A file's `name` is its path** from the workspace root, such as `src/list.c`. Use `basename` for display and `allFolders` to list folders: `Workspace.folders` is optional and only has to name the empty ones.
- **A new setting needs a default** in `defaults` in `model.ts`. `restore()` uses it for people who saved before the setting existed. If you remove an allowed value, convert it on load, as `restoreStandard` does.
- **`.ccnb` version 1 files must keep opening.** New fields must be optional. Update `docs/ccnb.md` with any format change.
- **Keep the revision check in `persist()`.** It stops an old tab from overwriting newer work.
- **When the browser is full, the last save must survive.** `persist()` writes in one transaction, which changes nothing if it fails. It then removes only what can be downloaded again, and after that leaves out the small steps of History. Tell the user about both.
- **History compares workspace states.** `useHistory.ts` records every change of a file by itself. When the reason matters, such as an import, change the workspace through `history.because(…)`.
- **Dialogs and background work must not write back an old copy.** A file can change while a dialog is open or a program runs. Look it up again by `id` and change only the fields you mean to change.
- **Opening and saving must not change a file.** Read real files with `docFromBytes` and write them with `fileBytes`, both in `contents.ts`. A file's `source` always uses `\n` and has no byte order mark. A file that is not text has `bytes` and an empty `source`, so never save its `source`.
- **Treat imported files and notebooks as untrusted.** Validate them and sanitize rendered HTML.

### Sync

- **`Workspace.sync` describes the workspace it is stored in.** Always save both together. If one is newer than the other, sync mistakes old code for an edit. Copy it with `...workspace` when you build a changed workspace, and leave it out of a new one.
- **Only sync to a private repository.** Check it before every save: its owner can publish it at any time. A repository the user opens can be public, and the Commit panel says so.
- **Read and write contents through `src/contents.ts`.** `syncedBytes` in `src/sync/content.ts` only leaves out notebook outputs.
- **Never drop a version.** When both sides changed a file, keep both. An edit wins over a deletion. Anything missing or unreadable on GitHub must not delete local work.
- **The sign-in helper stays minimal.** `helper/sign-in.js` only exchanges codes and refresh tokens. It must not store, log or receive anything else. The app's secret is stored at Cloudflare: never put it in this repository, a test or a chat. Deploying a change to the helper is a manual step for Celeste, described in [docs/github-sign-in.md](docs/github-sign-in.md).
- **Use `signedInKey` in place of a signed-in user's token.** `src/sync/signIn.ts` swaps in the real one for each request, because it changes every few hours.
- **Send the key only to `api.github.com`.** Each kind of key has its own record in storage and must never enter a workspace, an export or a log.
- **A workspace with `repository` is one branch on GitHub.** It is saved by the user's commits and never synced. Its changes are its differences from `repository.files`, so update that only with what a commit really saved. Never commit on top of work the user has not seen. `pull.ts` brings that work in and moves `repository` to the new commit in the same step.
- **Switching branch must not lose uncommitted work.** `branches.ts` replaces the files of the workspace when nothing is uncommitted. Otherwise the user decides: bring the changes, or leave them in this workspace and open the other branch in one of its own. Never open the same branch twice by switching: go to the workspace that has it.
- **Call `sync.restart()` before adding or removing a workspace.** A running sync knows the workspaces by their position. Switching workspace does it by itself.
- **Keep `src/sync/` and `src/repositories/` free of React.** `tests/fakeGitHub.ts` stands in for GitHub in both kinds of test.

### Running C code

- **Identify files and cells by `id`**, never by name or position. Both can change during a run.
- **Free mode replays earlier cells.** Anything the host gives a C program that can differ between runs, such as input, time or random numbers, must be recorded as an `Observation` and replayed by `SessionRun`. Otherwise old cells change their results.
- **Input has two routes:** JSPI, and a service worker for browsers without it. Anything that makes a program wait for the page must work through both.
- **Coverage, profiling, variables and the visualizer compile a private copy.** They must not alter the user's source, saved outputs or line numbers. Build new analysis on `probes.ts`.
- **Relative paths work in three places.** Clang resolves includes (`parentPaths.ts` adds the `..` that its file system lacks), the editor follows them with `resolveInclude`, and programs open files through `fileTree.ts`. A workspace’s `include` folder coincides with one of the compiler’s own, so `projectHeaders.ts` tells Clang which headers there are the project’s. Keep them consistent.
- **Threads take turns on one thread of the browser.** The static host does not provide what `SharedArrayBuffer` needs. Anything new that makes a program wait goes through `suspend` in `execute.ts`, so that its other threads go on meanwhile.
- **Keep the limits** on output, memory, time and recordings. They stop a runaway program from freezing the page.
- **Keep Clang flags consistent.** They appear in `compiler.worker.ts` (once for builds, once for completion), `scripts/example.mjs`, `scripts/parameters.mjs`, `scripts/native-libraries.mjs` (libraries compiled in advance), `src/runtime/userLibraries.ts` (libraries of the user) and `scripts/modern-sysroot.mjs`.

### Site and modules

- **Keep the interface scalable.** `src/ui/scale.css` sets the root font size from the window size, and `scripts/scalable-css.ts` turns px in our stylesheets into rem at build time. Write px in CSS as usual. In TypeScript, use `rem()` for a fixed size and `interfaceScale()` to convert pointer or window pixels, both from `src/ui/scale.ts`. Save panel sizes unscaled.
- **A new release must never leave Clover on its loading screen.** Browsers keep files for ten minutes, so `public/sw.js` must take every file without a hash in its name from the server. The script in `index.html` repairs a start that fails and offers a button when it is slow. It must work without Clover's own code. `tests/update.spec.ts` tests both with several releases.
- **Use relative URLs.** The live site is at the root of ide.clover-notebook.net, but a copy must also work in a folder of another site.
- **Code used by unit tests must run in plain Node.** Node only strips the types, so use the `.ts` extension in relative imports and avoid enums, constructor parameter properties, JSX and Vite-only imports such as `?raw`.
- **Logic does not depend on the interface.** Code outside `src/ui/` and the workbench should not import from `src/ui/`. The one existing exception is `download` in `useRunner.ts`.

## Make a change

1. **Look first.** Read the code involved, the open pull requests and the recent commits. Search for an existing function before writing a new one.
2. **Plan anything large.** Agree with Celeste before a change of architecture, storage format, major dependency or product behavior.
3. **Write it** in the right module, with tests.
4. **Run the checks,** then read your full diff as if someone else wrote it.
5. **Update the documentation** that your change makes wrong, including this file.
6. **Open the pull request** and report the result. If you may merge it, solve any conflict first and check afterwards that `main` was published. After several merges in a row, GitHub cancels the waiting runs except the newest, which publishes them all.

Decide small, reversible things yourself and mention them. Ask when the request is unclear in a way that changes the result, or when a step cannot be undone.

### Code

- Give each module one clear job, and keep logic out of components so it can be tested without a browser.
- Prefer the simplest design that solves today's problem and is easy to change. Do not build for imagined needs, and do not split code only to have more files.
- Use descriptive names. Some older code uses very short ones, such as `w` and `s` in `App.tsx`. Do not copy that style.
- Write comments that explain why, not what.
- Show clear errors that tell the user what to do next. Do not swallow failures.
- Do not leave dead code, unused imports or temporary workarounds.
- Refactor when it helps the task. Put a large refactor in its own pull request, with no change in behavior.
- Add a dependency only when it clearly beats writing the code. Check its size, maintenance and license, which must be permissive enough for an MIT project. Pin the exact version.
- Keep large files that we never edit out of this repository, roughly from 100 KB. Third-party C libraries go in [web-ide-libraries](https://github.com/clover-notebook/web-ide-libraries). JavaScript packages, the compiler and fonts come from npm. For anything else, agree with Celeste on a place first. Always use a fixed version, and check a checksum for downloads outside npm.
- Never commit passwords, tokens or personal data.

### Interface

- Reuse the components in `src/ui/common.tsx` and the color variables defined in `src/themes.ts`, such as `var(--accent)`. Do not write fixed colors for text or surfaces.
- **Every text of the interface goes through `t()`**, also labels, tooltips, messages and errors. Unit and browser tests check it.
  - `t("Delete {name}?", { name })` fills in values. Never build a sentence from pieces, because the order of words differs. Use `plural()` for a number of things, `rich()` for a text with elements inside, `formatNumber()` for numbers and `locale()` for dates.
  - `t()` works while something is drawn. For a text in a constant, write `msg("…")` there and `t(…)` where it is shown.
  - The same English word can need two translations. Tell them apart with `t("Open||adjective")`, which shows "Open".
  - After you add or change a text, run `npm run translations -- --fix` and fill in the empty lines of **every** catalog. Match the words that a catalog already uses. The name Clover Notebook, code, file names and Git's own words are not translated.
  - C diagnostics from Clang, the update news, commit messages and everything written into the user's files stay in English.
  - Check a new part of the interface with `?lang=ar`, which is laid out from right to left, and `?lang=de`, which has long words. In CSS write `left` and `right` as usual. In TypeScript, use the helpers in `src/ui/direction.ts` for pointer movements and arrow keys.
- For a logo, use `src/ui/Brand.tsx`, and never redraw or recolor it. It keeps the brand colors in every theme: mint `#0ae2a2` on dark, jade `#00835d` on light. Dark and Light are built on the same colors. Icons for browsers and installed apps are in `public/icons/`. The kit reserves the mark with open pages under the C for very large displays.
- The terminal can be in a browser window of its own (`src/ui/childWindow.ts`). Inside it, use the element's own window and document (`viewOf`, `node.ownerDocument`) for the clipboard, observers, timers, selection and pixel sizes, not the global ones.
- **Clover must stay light with big projects.** Try a visible change with a thousand files and a 200-cell notebook. A list that can get long and whose rows are equally high uses `src/ui/VisibleRows.tsx`, which only creates the rows near the visible part. Work that every key press repeats must not read all files again.
- For width breakpoints, use `@container page (max-width: …)` instead of `@media`, so they follow the zoom.
- Check every theme (at least Light, Dark and Gray), compact view, narrow screens (800 px and below) and keyboard use.
- Cover the empty, loading, error and success states.
- Animate what opens, closes or moves with the shared helpers: `src/ui/motion.ts` and `motion.css`, `Fold` for sections and `Rearrange` for lists. State changes at once and only the picture follows, so never delay an action until an animation ends. Keep it under 200 ms at normal speed and still with reduced motion. Users choose the speed in Settings, so never write a fixed duration: use `var(--motion)` or `var(--motion-quick)` in CSS, `motionTime()` in TypeScript and `reveal()` instead of the browser's smooth scrolling. Large artwork beside a sliding panel may move but not change size, because drawing it again is slow. See `.start-waves` in `start.css`.
- Something new that floats over the page, such as a menu, joins the list in `src/ui/glass.css` for the slight glass look. The liquid glass of menus, on by default and optional, lives in `src/ui/liquidGlass/`. Dialogs and docked panels stay solid.
- For a new shortcut, check for conflicts with the browser and the editor, then add it to the in-app list (`src/workbench/shortcuts.ts`) and the README table.

### Tests

- Put logic in a unit test and user-visible behavior in a browser test. A bug fix needs a test that fails without the fix.
- A new browser starts with example files in the Explorer and nothing open. A browser test that needs an open notebook or program starts with `openExamples(page)` from `tests/examples.ts`.
- In browser tests, find elements by role and accessible name where possible, and wait for a visible result instead of a fixed delay.
- Never weaken, skip or delete a valid test to get a pass. If a test is wrong, explain why in the pull request.
- To check a whole area in full, as the libraries do, add a file such as `tests/checks/themes.check.ts`. `npm run checks` and CI pick it up without other changes. `npm run checks -- themes` runs only that one.

### Add support for a file type

- To show a file differently from text, such as an image preview, add a module to `src/ui/views/` whose default export is a `FileViewType` from `src/ui/fileViews.tsx`. Clover finds it by itself. A file opens with its first matching view, and a bar above it switches to the others and to the text editor. Put a view's own buttons in that bar with `createPortal(…, tools)`.
- For its icon, extend `FileIcon` in `src/ui/common.tsx`. For syntax colors, add the CodeMirror language in `src/ui/Editor.tsx`, or in `src/editor/buildFiles.ts` for a build tool's files.
- A file type without any support opens as text, or in the hex viewer (`src/ui/views/hex.tsx`) when it is not text.

### Add a C library

1. Put it in [clover-libraries](https://github.com/clover-notebook/clover-libraries) if it is written for Clover Notebook, where it must work in every other program too, or in [web-ide-libraries](https://github.com/clover-notebook/web-ide-libraries) if it is third-party. Follow the README there, merge it first, then update the commit and checksum in `scripts/libraries.mjs`.
2. Register it in `headers` in `src/runtime/compiler.worker.ts`. If it has a small `.c` implementation, link it there as cJSON does. For a larger one, leave this file alone and add an entry to `scripts/native-libraries.mjs` instead, with its license notice. Skip step 4 then.
3. Add an example in C to `src/libraries.ts` and one in C++ to `src/cppExamples.ts`, then its entry to `extras` in `src/catalog.ts` and its documentation to `src/documentation.ts`. Add the same links to `docs/README.md` in web-ide-libraries. A library written for Clover Notebook has its page beside it, in clover-libraries.
4. For third-party code, add its license notice in `scripts/prepare.mjs`.
5. Add a check for each feature in `src/checks/c/`, named after the header (`src/checks/plan.ts` lists what a check can expect, such as output or charts), and list its public names in `tests/library-names.ts`. Then run `npm run build` and `npm run check:libraries`, which tries every feature in C and in C++. A C header needs `extern "C"` for C++. If it has none, add it with `cLinkage()` in `scripts/native-libraries.mjs`. List what cannot work in `src/webLimits.ts`.
6. Add tests and update the library table in the README.

### Make a release

A release is a fixed version on GitHub that people can return to. Celeste wants one from time to time, once enough has been added.

1. Set the version with `npm version <version> --no-git-tag-version` in a pull request. **About Clover Notebook** shows it. Celeste decides when Clover becomes 1.0.
2. After the merge, wait until `main` is published. Build that commit and zip the contents of `dist/`.
3. Create the release from that commit with a tag such as `v0.2.0`, and attach the ZIP as `clover-0.2.0-website.zip`. Say what is new for users, what is experimental and what is not confirmed yet. Link pictures by the tag, not by `main`, so that they stay the same.

## Work with the other contributors

Celeste, ChatGPT and Claude all work here, sometimes at the same time. Commits can appear under Celeste's name whoever wrote them, so do not judge authorship from the Git log.

- Start from the latest `main`. If an open pull request touches the same code, build on it or tell Celeste. Do not redo it.
- Do not push to another contributor's branch, force-push shared history or discard changes you did not make, unless Celeste asks.
- In a merge conflict, understand both sides and keep the purpose of both.
- Use one pull request per feature or fix. If one depends on another, say so and give the order.
- Name branches after the work, such as `fix/rename-during-run`. A prefix required by your tool is fine.
- Write commit subjects as a plain sentence starting with a verb, such as "Explain grouped linker failures and let users choose build sources". Do not use prefixes like `feat:`.

A pull request description says:

- what changes for the user, and why
- any important design choice
- which checks you ran and their results
- what is unfinished, unverified or risky
- which AI did the work

If you must stop early, push your branch and write in the pull request what is done, what remains and what you learned. The next contributor cannot see your conversation.

## Before you say it is done

- [ ] It does everything that was asked, including the edge cases.
- [ ] `npm test`, `npm run build`, `npm run e2e` and `npm run checks` pass on the final code. For a change to documentation only, checking links and facts is enough.
- [ ] You tried a visible change in the real app.
- [ ] Existing workspaces and notebooks still open.
- [ ] You read the full diff, and it contains nothing unrelated.
- [ ] The documentation is still correct.

If any of these is missing, call the work partly done and say what is missing. Then tell Celeste the result in plain language: what changed, what you checked, any problem you noticed, and the link to the pull request.
