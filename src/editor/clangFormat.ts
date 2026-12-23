import type { TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

// Returns false when the code changed while the formatter was loading.
export async function clangFormat(
  view: EditorView,
  {
    indent,
    finalNewline,
    apply,
  }: {
    indent: number;
    finalNewline: boolean;
    apply: (change: TransactionSpec) => void;
  },
) {
  const before = view.state.doc;
  // Load the WebAssembly formatter only when someone formats code.
  const lib = await import("@wasm-fmt/clang-format/vite");
  await lib.default();
  if (before !== view.state.doc) return false;
  const result = lib.format(
    before.toString(),
    "code.c",
    `{BasedOnStyle: LLVM, IndentWidth: ${indent}, ColumnLimit: 100}`,
  );
  apply({
    changes: {
      from: 0,
      to: before.length,
      insert: finalNewline ? result : result.trimEnd(),
    },
  });
  view.focus();
  return true;
}
