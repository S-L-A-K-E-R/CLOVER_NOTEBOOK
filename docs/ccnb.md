# Clover Notebook (.ccnb and .cppcnb) v1

A notebook is UTF-8 JSON. Importing it never starts execution. Use Run All, the cell play button, Ctrl+Enter or Shift+Enter.

```json
{
  "format": "clover-c-notebook",
  "version": 1,
  "cells": [
    { "kind": "markdown", "source": "# Sample" },
    { "kind": "declarations", "source": "int twice(int x) { return x * 2; }" },
    { "kind": "code", "source": "int n = 21;" },
    {
      "kind": "code",
      "source": "printf(\"%d\\n\", twice(n));",
      "output": { "text": "42\n", "series": [] }
    }
  ]
}
```

## Cell semantics

- **Code** cells are statements inside a generated `main(int argc, char **argv)`. Use a regular `.c` file for programs that define their own `main`. Standard I/O is included automatically. Quoted includes start from the notebook’s own folder, then the workspace root. Ordinary single-line includes in code cells are lifted to the file scope. Keep multi-line or conditional preprocessing in a Declarations cell.
- **Declarations** cells appear at file scope, in order, before the generated main. Define functions, macros and types here. Put their own includes above their definitions.
- **Markdown** cells contain formatted text. Double-click to edit, then press Ctrl+Enter to render. Rendered HTML is restricted to text, code, lists, links and tables.

## C++ notebooks

The name of a notebook decides its language, like the name of a source file: `.ccnb` is C and `.cppcnb` is C++. The format is the same. Choose the language when you create the notebook, or change it with **C | C++** in the notebook toolbar, which renames the file. Changing it starts a fresh session and marks outputs for refresh. A `.ccnb` file with the optional top-level field `"language": "c++"` is in C++ too, because the first C++ notebooks were saved that way. A `.cppcnb` file has no such field.

Everything on this page applies to both languages, with these differences:

- `<cstdio>` and `<iostream>` are included automatically, without `using namespace std;`. Write that line in a Declarations cell for the whole notebook, or in a Code cell for the cells after it.
- Functions, templates, namespaces and member functions defined outside of their class belong in a **Declarations** cell. Lambdas and classes without templates also work in a Code cell.
- In **Free** mode, objects live on for the next cell. They are destroyed only at the end of each hidden program, so nothing that their destructors print or draw then is shown. Put an object in its own `{ }` to see its destructor at work. In **Top to bottom** mode each run is a whole program, so the last cell shows what the destructors print.
- An exception that no cell catches ends the run like any other failure, and leaves the previous session intact in Free mode.

## Execution order

Choose the mode at the right of the notebook toolbar or under **Run → Notebook execution mode**. The setting applies to the play button, **Ctrl+Enter**, **Shift+Enter** and **Run again**. Shift+Enter also advances to the next cell.

| Mode | What happens when you run a cell |
| --- | --- |
| **Free** (default) | The selected cell uses the last successful state of this notebook. You can skip cells, go back or repeat a cell. |
| **Top to bottom** | Each run starts fresh and executes all Code and Declarations cells from the top through the selected cell. Markdown is skipped. Input prompts appear again and later cells stay untouched, with old outputs marked for refresh. |

Switching modes resets variables, input history and execution numbers. Existing outputs remain visible and are marked for refresh. **Run All** (F8) starts fresh in page order in both modes. **Build only** and **Export WebAssembly** also use document order and leave the session alone.

The optional top-level field `"executionMode": "top-to-bottom"` travels with the `.ccnb` file, even without outputs. Files with `"executionMode": "free"` or no mode field open in Free mode. CLOVER omits the field when saving a Free notebook.

### Example

Run cells 3, 4, 5 and then 4 again. The number in brackets beside a cell shows its last successful execution in the session.

| Cell selected | Code | Selected cell output in Free | Selected cell output in Top to bottom |
| --- | --- | --- | --- |
| 3 | `int x = 3;` | | |
| 4 | `printf("%d", x);` | `3` | `3` |
| 5 | `x = 8;` | | |
| 4 | `printf("%d", x);` | `8` | `3` |

A new declaration such as `int x = 8;` in a Code cell also works. Each step opens a nested C scope, so a new declaration shadows the previous variable. Use assignment to change the original variable when a pointer still refers to it.

- In **Top to bottom**, changing code or its order marks affected outputs from the first change onward for refresh. Rerun a cell to refresh results through that point.
- In **Free**, each notebook has a separate session. Editing, moving or deleting a cell leaves its past effects in the session. Run a Declarations cell before using its functions.
- **Clear outputs** keeps variables. In Free mode, **Restart session** forgets variables, input and execution numbers, leaving earlier outputs marked for refresh. Reloading the page starts new sessions. Saved text and plots remain visible with **Saved output · session empty**. **Run through this cell** starts fresh at the top and stops at that cell without changing modes. In Free mode the new state, including answers to input prompts, is available to subsequent cells. A saved result stays labeled until it is replaced or cleared.
- In Free mode, compiler errors, Stop, timeouts, an early `return` or `exit`, and runtime failures leave the previous session intact.

### How the browser reconstructs state in Free mode

CLOVER compiles a fresh WebAssembly program from the successful source snapshots in execution order, followed by the selected cell. It silently replays past statements in an isolated filesystem. Earlier terminal input, clock readings, randomness from the host and frame controls are reused. Only new output, prompts, plots and frames are shown. Diagnostics use the cell's current position and its original line number. An edited or deleted source snapshot is identified by its execution number.

Rebuilding takes longer as a session grows, and replay counts toward the run timeout. A session holds up to 512 executions, 8 Mi code units of source, 100,000 recorded host events and 8 MiB of input and sampled bytes. Use **Restart session** or **Run All** to start over. File-scope code uses the latest executed version of each Declarations cell. Replacing a definition, changing workspace headers or data, or changing compiler settings or arguments can affect reconstructed values. Use **Run All** after those changes for a reproducible result.

## Output and portability

An optional `output` object stores `text` and a `series` array of objects shaped like `{"name":"Curve","points":[[0,0],[1,1]]}`. Coordinates must be finite numbers. An optional `charts` array stores the other charts in the order they were drawn. Each has a `kind`, and optionally a `title` and the axis names `x` and `y`:

| Kind | Other fields |
| --- | --- |
| `lines` | `series`, as above |
| `bars` | `labels`, and `series` with a `name` and one of the `values` per label. `null` leaves a gap. |
| `histogram` | `series` with a `name` and its `values`, and optionally the number of `bins` |
| `heatmap` | `name`, `columns` and `values`, row by row from the top. `null` has no color. |

An optional `pictures` array stores objects with a `title`, a `width`, a `height` and a `png` file as base64. Sounds are not stored. Optional boolean flags `stale` and `error` mark older output and diagnostics. Execution history and recorded inputs live only in the open page. The graphics window, program files, editor state, session IDs, per-browser compiler settings and custom workspace headers are separate.

A file can contain up to 200 cells. Import accepts files up to 4 MiB. Pictures take up to 2 MiB of a notebook file, or less when the rest is large. Later pictures that do not fit are left out of the file, but stay in the open notebook. For large plots or private output, choose **File → Download without outputs**. Use **Export workspace ZIP** when a notebook depends on local headers or datasets. See [signals.ccnb](../src/signals.ccnb) for a generated example.
