# CLOVER NOTEBOOK

CLOVER is a local-first C workspace for the browser. Edit a C program or a `.ccnb` notebook, compile it with Clang 22, and run it with interactive standard input. The site serves static files. Source, input, and build results stay in your browser.

[Open on GitHub Pages](https://s-l-a-k-e-r.github.io/CLOVER_NOTEBOOK/) · [Build and deployment](https://github.com/S-L-A-K-E-R/CLOVER_NOTEBOOK/actions/workflows/pages.yml) · [Notebook format](docs/ccnb.md)

## Try it

- **Notebook** — Open `signals.ccnb`, change `amplitude`, and press **Run All**. Click a series in the legend to hide it, hover to inspect samples, or download a PNG.
- **Insert a cell** — Hover between two cells and choose **+ Code** or **+ Markdown**. You can also tab to the buttons. The buttons at the bottom always append a cell.
- **Execution mode** — Choose **Free** (the default) or **Top to bottom** in the notebook toolbar. Press **Ctrl+Enter** to run just the selected cell in Free mode, or start fresh and run through that cell in Top to bottom mode. **Run All** always starts at the top. The mode is saved with each notebook. [How notebook sessions work](docs/ccnb.md#execution-order)
- **Program** — Open `main.c` and press **F5**. The first build fetches about 29 MB of toolchain assets. The IDE verifies them against its build manifest, then caches them when storage is available.
- **Visualize execution** — Open the arrow beside Run and choose **Visualize execution** for a C file or **Visualize all cells** for a notebook. [Try the factorial example](#execution-visualizer).
- **Input** — `scanf`, `fgets`, and `getchar` wait for input in the terminal. Press Enter to submit a line and Ctrl+D to send EOF. Use Shift+F5 to stop a program.
- **Files** — Drop files onto the workspace or use **File → Open files**. Press Ctrl+Shift+S to download the current file or choose **File → Export workspace ZIP** for a portable backup. ZIP import accepts supported files at the root and gives duplicates new names.
- **Select files** — Hover over a row in Explorer or use Tab to reveal its checkbox. On a touchscreen, tap **Select files**. Check one file to reveal all boxes. Shift+click selects a range and Ctrl/Cmd+click toggles individual files. Open a file normally or click elsewhere in the workspace to clear the selection.
- **Work with a selection** — Right-click a checked row, open its **…** menu or click the selected count to open, copy, duplicate, download, snapshot or delete the group. An unchecked row’s menu acts on that file alone. Paste creates independent copies in the same workspace and selects them. The file clipboard lasts until you reload or close the tab.
- **Documentation comments** — Use `///` for one line or `/** … */` for a block. Clover shows these comments in bold teal in C files, headers and notebook code cells.
- **Libraries** — The boxes icon opens the library picker. Insert a header or open a standalone example. The example runs when you press Run.
- **Extensions** — Open the blocks icon on the left. Choose **Download example**, then **Load extension** and pick the downloaded file. Select a few lines and click **Run extension** to preview a change. [Write a local extension](docs/extensions.md)

CLOVER autosaves to IndexedDB in the current browser profile. If another tab saves newer work, export your pending changes before reloading. Save a snapshot before a major edit. History keeps the last 20 snapshots and deletions. Restore opens a separate copy. Clearing site data removes local work. For a shared computer, download your work and clear the site data when finished.

## Workspace

After Run or Build, Clang errors and warnings appear at the end of the relevant line. Hover for all messages there. Toggle inline messages under Settings → Editor. Editing clears old messages.

| Control | What it does |
| --- | --- |
| Ctrl+K | Search files and commands |
| Ctrl+Shift+F | Find text across the workspace |
| Ctrl+F / Ctrl+G | Find and replace in an editor / go to line |
| Ctrl+Space / Ctrl+/ | Complete a word / toggle a comment |
| Alt+Shift+F | Format the active C file or cell with clang-format |
| Ctrl+Enter / Shift+Enter | Run the current cell / run it and advance |
| Ctrl/Cmd+A / Escape in Explorer | Select all files / clear selection |
| Ctrl/Cmd+C / Ctrl/Cmd+V in Explorer | Copy selected files / paste copies |
| Ctrl/Cmd+D in Explorer | Duplicate selected files |
| Ctrl/Cmd+S | Highlight the local autosave status without downloading anything |
| Ctrl/Cmd+Shift+S | Download the active file, or the checked files in Explorer (multiple files become one ZIP) |
| Delete in Explorer | Review the checked files and confirm deletion |
| Ctrl+B / Ctrl+backtick | Toggle the sidebar / terminal |
| Ctrl+, | Open settings |

**Compiler settings** offer C90, C99, C11, C17 and their GNU variants. New workspaces use C17. The C menu shows the ISO publication year beside each standard. In Compiler settings, select an optimization level to see how it affects build time, speed or file size. You can also set extra warnings, arguments and a run timeout. Clang targets wasm32-wasi. Language mode and library availability are separate. Native system SDKs, arbitrary binaries, OS process creation, and hardware access are outside the target.

C23 and GNU23 are marked **Coming soon** until the full library is ready. Workspaces previously set to C23 open in C17, and GNU23 workspaces open in GNU17. Files are unchanged. In C17, include `<stdbool.h>` for `bool`, `true` and `false`, and use `printf("%d", hey)` for a boolean’s numeric value.

A program uses the active `.c` and workspace headers. Turn on **Link all C files** to build multiple translation units with one `main`. Notebooks build independently. The Run menu also supports building without execution and downloading the linked WebAssembly module. Programs using CLOVER imports need a matching host.

**Terminal settings** control when the panel opens and whether it sits below the editor, docks on the right, floats, or fills the workbench. Drag a dock divider to resize. In manual mode use the status bar to answer an input request. On narrow screens the right panel stacks below the editor.

**Virtual files** are isolated to one program run or notebook session. Sibling text files are readable via `fopen`. New or modified top-level files up to 4 MiB each appear in the terminal's Files panel for download, up to 50 files. They do not overwrite workspace files.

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

## Included libraries

Use **Libraries** to filter by header, keyword or common function name. Standard C lists the 31 ISO headers through C23 with their introduction dates. A check mark means an explicit include is already present. The panel explains why unsupported headers are unavailable. In Free mode an include goes into the selected C cell when possible. In Top to bottom mode it goes into the first C cell. Run the edited cell before using that header elsewhere.

| Header | Available functionality |
| --- | --- |
| Standard C | WASI SDK and libm. The runtime lacks signal emulation, non-local jumps and native threads. C23 additions remain on hold. |
| [SDL3/SDL.h](src/headers/SDL.h) | Independent Canvas subset for single-file video examples. One window, default flags and renderer, lines, points, rectangles, frame presentation, ticks and Escape as SDL_EVENT_QUIT. No audio, textures or general input events. |
| [stats.h](src/headers/stats.h) | Clover Stats computes a streaming mean, range, population variance and standard deviation. |
| [stb_ds.h](src/vendor/stb_ds.h) | Dynamic arrays and hash tables. Clover links the implementation automatically unless your source already defines STB_DS_IMPLEMENTATION. |
| [plot.h](src/headers/plot.h) | `plot("series", x, y)` adds a point. Up to 16 series per plot and 20,000 points per run. |
| [cJSON.h](src/vendor/cJSON.h) | cJSON 1.7.19. A direct include links its implementation automatically. |
| [raymath.h](src/vendor/raymath.h) | raymath from raylib 5.5, configured for static inline use |
| [raylib.h](src/headers/raylib.h) | CLOVER's independent Canvas implementation of a subset of the Raylib 2D API. Window sizing, primitives, text, frame timing, selected keys, mouse position and buttons. No audio, textures, 3D or full engine. |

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
```

The Playwright tests open a production build under `/CLOVER_NOTEBOOK/`. To use a locally installed Chromium, set `CHROMIUM_PATH` to the executable. Run `npm run example` to regenerate the bundled notebook with real output.

### Developer-only C23 preview

Run `npm run build:c23` and `npm run e2e:c23` to test experimental C23 and GNU23 support, including binary output with `%b`. Use `npm run preview -- --outDir dist-c23 --port 4174` to try the preview on a separate local origin. The preview has its own assets and output directory. GitHub Pages publishes only the regular `dist/` build.

## Hosting

If a saved tab at the old `/CLOVER/` address opens but Clang returns 404, wait for **Saved locally**, close the old tab and open [CLOVER Notebook](https://s-l-a-k-e-r.github.io/CLOVER_NOTEBOOK/) in the same browser profile. Both addresses share the workspace on this origin. Update your bookmark and keep site data intact.

Deploy the contents of `dist/` to a static HTTPS origin, or serve them locally with `npm run preview`. Open the HTTP URL. Workers and offline storage require a web origin. The build uses relative paths and hosts the compiler, JavaScript and fonts together.

For GitHub Pages choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. The [workflow](.github/workflows/pages.yml) runs checks on pull requests, then builds and publishes pushes to `main`. It also supports **Run workflow**. Deployment uses GitHub's Pages environment.

After the service worker installs and one build with network access finishes, cached assets can support offline reload and compilation. Private browsing and storage eviction can affect availability. The compiler runs in a separate worker, and each program gets a fresh worker. The default runtime limit is 30 seconds, suspended during input. WebAssembly memory is limited to 128 MiB and terminal output to 512 KiB per run.

## Source and notices

The isolated C23 preview compiles a [modified WASI libc formatter](src/vendor/wasi-libc/vfprintf.c) from [WASI SDK 33](https://github.com/WebAssembly/wasi-libc/tree/wasi-sdk-33/libc-top-half) with binary output support (`%b` and `%B`). Its [musl license](src/vendor/wasi-libc/COPYRIGHT) is included in the generated notices. When changing the compiler package, verify the private `FILE` layout and formatter configuration against the new sysroot before updating the checksum in `scripts/prepare.mjs`.

The compiler uses [llvm-core](https://www.npmjs.com/package/@wasm-idle/llvm-core) with assets from [clang-wasm](https://www.npmjs.com/package/@live-codes/clang-wasm). The editor uses CodeMirror 6. The WASI adapter extends browser_wasi_shim for live input. Browser builds include generated dependency notices in `third-party/notices.txt`. Vendored [stb_ds 0.98](https://github.com/nothings/stb/blob/master/stb_ds.h) (upstream blob `f3704462f9873e43cd33eed46a25a3de3087547a`, trailing spaces removed), [cJSON](https://github.com/DaveGamble/cJSON/tree/v1.7.19) and [raymath](https://github.com/raysan5/raylib/blob/5.5/src/raymath.h) retain their upstream notices.
