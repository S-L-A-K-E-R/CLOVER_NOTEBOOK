# Local extensions

Open **Extensions** from the left rail, the View menu or the command palette. **Load extension** reads one local JavaScript file into the current tab. **Run extension** executes it once against the editor named in the panel. You can remove a module with the trash icon and load a revised copy. Reloading clears all modules. They stay out of workspace saves, notebooks and ZIP exports.

Use **Download example** to try [comment-lines.js](../examples/comment-lines.js) offline. With no selection it counts lines. With text selected it previews a comment. Review the preview before applying it. Ctrl+Z undoes an applied edit.

## Write a module

Save this as `todo.js`, load it, then run it with the cursor in a C file or notebook code cell.

```js
export function run({ selection }) {
  return { insert: "// TODO " + (selection || "Describe the next step") };
}
```

Use a self-contained `.js` or `.mjs` file up to 256 KiB. Export a synchronous or asynchronous `run(context)` function. Each invocation gets a fresh worker and a copy of the active editor's contents.

| Field | Value |
| --- | --- |
| `fileName` | Name of the file or notebook |
| `cell` | `null` for files, otherwise an object with a one-based `index` and a `kind` of `code`, `declarations` or `markdown` |
| `source` | Full text of the active file or just the active cell. Open rendered Markdown for editing first. |
| `selection` | Primary selection, or an empty string at the cursor |
| `from`, `to` | Zero-based UTF-16 offsets into `source`, with an exclusive end |

Return an object with a plain-text `message` (up to 4,096 UTF-16 units), a non-empty `insert` string (up to 65,536 units), or both. Clover shows the message and previews the proposed insertion or replacement. The user must confirm each edit. If the editor or selection changes, run the module again.

Only load code you trust. Clover runs the module in a worker inside a sandboxed frame with an opaque origin and a policy blocking network requests. There is no workspace, terminal or compiler API. Closing the panel or removing the module stops the run. Clover also stops runs after three seconds. The time limit does not cap memory use.
