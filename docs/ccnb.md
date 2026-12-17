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

Running through a cell rebuilds the prefix from the beginning in one process. Variables from earlier cells are in scope. Earlier prompts, file writes and random calls execute again. Later code does not run. An early return ends the process. The IDE uses line directives to map errors to a cell and its original line number.

## Output and portability

An optional `output` object stores `text` and a `series` array of objects shaped like `{"name":"Curve","points":[[0,0],[1,1]]}`. Coordinates must be finite numbers. Optional boolean flags `stale` and `error` mark older output and diagnostics. The graphics window, input stream, program files, editor state, session IDs, per-browser compiler settings and custom workspace headers are separate.

A file can contain up to 200 cells. Import accepts files up to 4 MiB. For large plots or private output, choose **File → Download without outputs**. Use **Export workspace ZIP** when a notebook depends on local headers or datasets. See [signals.ccnb](../src/signals.ccnb) for a generated example.
