# Clover C Notebook (.ccnb) v1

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

- **Code** cells are statements inside a generated `main(int argc, char **argv)`. Use a regular `.c` file for programs that define their own `main`. Standard I/O is included automatically. Ordinary single-line includes in code cells are lifted to the file scope. Keep multi-line or conditional preprocessing in a Declarations cell.
- **Declarations** cells appear at file scope, in order, before the generated main. Define functions, macros and types here. Put their own includes above their definitions.
- **Markdown** cells contain formatted text. Double-click to edit, then press Ctrl+Enter to render. Rendered HTML is restricted to text, code, lists, links and tables.

## Execution order

The play button and **Ctrl+Enter** run the selected cell using the state left by successful runs in this notebook. **Shift+Enter** also moves to the next cell. The number in brackets shows the last successful execution of that version of the cell.

| Execution | Cell | Code | Output |
| --- | --- | --- | --- |
| 1 | 3 | `int x = 3;` | |
| 2 | 4 | `printf("%d", x);` | `3` |
| 3 | 5 | `x = 8;` | |
| 4 | 4 | `printf("%d", x);` | `8` |

A new declaration such as `int x = 8;` in a Code cell also works. Each step opens a nested C scope, so a new declaration shadows the previous variable. Use assignment to change the original variable when a pointer still refers to it.

- You can skip cells, run a cell repeatedly and switch notebooks. Each notebook has a separate session. Editing, moving or deleting a cell leaves its past effects in the session.
- **Clear outputs** keeps variables. **Restart session** forgets variables, input and execution numbers, leaving earlier outputs marked for refresh. Reloading the page starts new sessions. Saved outputs may still be visible.
- **Run All** (F5) starts from scratch in document order and replaces the session on success. **Build only** and **Export WebAssembly** also use document order and leave the session alone.
- Compiler errors, Stop, timeouts, an early `return` or `exit`, and runtime failures leave the previous session intact. Run a Declarations cell before using its functions in individual runs.

### How the browser reconstructs state

CLOVER compiles a fresh WebAssembly program from the successful source snapshots in execution order, followed by the selected cell. It silently replays past statements in an isolated filesystem. Earlier terminal input, clock readings, randomness from the host and frame controls are reused. Only new output, prompts, plots and frames are shown. Diagnostics use the cell's current position and its original line number. An edited or deleted source snapshot is identified by its execution number.

Rebuilding takes longer as a session grows, and replay counts toward the run timeout. A session holds up to 512 executions, 8 Mi code units of source, 100,000 recorded host events and 8 MiB of input and sampled bytes. Use **Restart session** or **Run All** to start over. File-scope code uses the latest executed version of each Declarations cell. Replacing a definition, changing workspace headers or data, or changing compiler settings or arguments can affect reconstructed values. Use **Run All** after those changes for a reproducible result.

## Output and portability

An optional `output` object stores `text` and a `series` array of objects shaped like `{"name":"Curve","points":[[0,0],[1,1]]}`. Coordinates must be finite numbers. Optional boolean flags `stale` and `error` mark older output and diagnostics. Execution history and recorded inputs live only in the open page. The graphics window, program files, editor state, session IDs, per-browser compiler settings and custom workspace headers are separate.

A file can contain up to 200 cells. Import accepts files up to 4 MiB. For large plots or private output, choose **File → Download without outputs**. Use **Export workspace ZIP** when a notebook depends on local headers or datasets. See [signals.ccnb](../src/signals.ccnb) for a generated example.
