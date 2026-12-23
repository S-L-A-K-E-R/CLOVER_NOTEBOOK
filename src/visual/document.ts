import { fileBytes } from "../contents.ts";
import { MAX_FILE, type Doc } from "../model.ts";
import { basename } from "../paths.ts";
import { sameSource, withCells } from "../workspace.ts";
import { add, indexDraft, type Draft } from "./edit.ts";
import { bodies, fields, named, validName, type Block } from "./model.ts";
import { createBlock } from "./palette.ts";

export function visualSource(file: Doc, unit: string) {
  if (file.bytes) throw Error("Choose a text file.");
  if (!file.cells && file.id === unit) return file.source;
  const cell = file.cells?.find((c) => c.id === unit && c.kind !== "markdown");
  if (!cell) throw Error("Choose a code or declarations cell.");
  return cell.source;
}

// Use the current document so even a newly delivered output survives. Apply
// the same output-staleness rules and text metadata as a keyboard edit.
export function applyVisual(
  original: Doc,
  current: Doc,
  unit: string,
  source: string,
): Doc {
  if (
    current.bytes ||
    current.name !== original.name ||
    !sameSource(original, current)
  )
    throw Error(
      "The source changed. Keep a copy of your draft and reopen the editor.",
    );
  if (visualSource(current, unit) === source) return current;
  const next = current.cells
    ? withCells(
        current,
        current.cells.map((cell) =>
          cell.id === unit ? { ...cell, source } : cell,
        ),
      )
    : { ...current, source };
  if (fileBytes(next).length > MAX_FILE)
    throw Error(
      "The updated file would exceed Clover’s 4 MB limit. Download the code or shorten the draft.",
    );
  return next;
}

// A draft can be taken out of the editor even when the file changed or
// Apply is unavailable. A cell exports its C source, not a whole notebook.
export function sourceDownload(file: Doc, unit: string, source: string) {
  const name = basename(file.name);
  if (!file.cells) return { name, bytes: fileBytes({ ...file, source }) };
  const cell = file.cells.findIndex((c) => c.id === unit);
  return {
    name: name.replace(/\.ccnb$/, "") + ".cell-" + (cell + 1) + ".c",
    bytes: new TextEncoder().encode(source),
  };
}

export function ensureIOHeader(draft: Draft, cpp = false) {
  const root = bodies(draft.program)[0];
  const header = cpp ? "iostream" : "stdio.h";
  if (
    root.role !== "file" ||
    root.items.some(
      (n) =>
        n.kind === "Include" &&
        ["<" + header + ">", '"' + header + '"'].includes(named(n, "Header")),
    )
  )
    return draft;
  const before = root.items.findIndex(
    (n) => !["Comment", "Include"].includes(n.kind),
  );
  return add(
    draft,
    root.id,
    createBlock("Include", indexDraft(draft), undefined, cpp),
    before < 0 ? undefined : before,
  );
}

export function problem(
  draft: Draft,
): { node?: Block; message: string } | undefined {
  if (draft.loose.length)
    return {
      node: draft.loose[0].node,
      message:
        "Connect the remaining value blocks or remove them before applying.",
    };
  const index = indexDraft(draft);
  for (const node of index.nodes.values()) {
    for (const field of fields(node)) {
      if (field.control === "name" && !validName(field.text))
        return {
          node,
          message: "Use a name that starts with a letter or underscore.",
        };
      if (
        !field.text.trim() &&
        !["text", "code"].includes(field.control) &&
        field.label !== "Size" &&
        !(node.kind === "Define" && field.label === "Value")
      )
        return {
          node,
          message:
            "Fill in the " +
            field.label.toLowerCase() +
            " on the " +
            node.kind.toLowerCase() +
            " block.",
        };
      if (
        field.control === "number" &&
        !/^([+-]?\.?\d[\w.'.+-]*|true|false)$/.test(field.text)
      )
        return {
          node,
          message: "Enter a number or connect an expression instead.",
        };
    }
  }
  return undefined;
}
