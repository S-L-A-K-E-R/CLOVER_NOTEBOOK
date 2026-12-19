// Download this file, edit it and load it from Clover’s Extensions sidebar.
// Select C code to preview a comment, or run with no selection for a line count.
export function run({ fileName, cell, source, selection }) {
  if (!selection) {
    const target = cell ? `${fileName} · cell ${cell.index}` : fileName;
    const lines = source.split("\n").length;
    return {
      message: `${target} has ${lines} ${lines === 1 ? "line" : "lines"}. Select text to comment it out.`,
    };
  }
  return {
    message: "Comment out the selected text",
    insert: selection.replace(/^(?=.)/gm, "// "),
  };
}
