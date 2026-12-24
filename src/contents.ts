import { checkPath, newDoc, serialize, uid, type Doc } from "./model.ts";
import { isNotebook } from "./language.ts";
import { decodeText, encodeText, splitFormat } from "./textFormat.ts";

// The way in and out for file contents. Everything that reads or writes real
// files (import, export, programs, sync) goes through here, so that opening and
// saving a file never changes a byte that the user did not edit.

export function docFromBytes(name: string, bytes: Uint8Array): Doc {
  checkPath(name);
  const text = decodeText(bytes);
  if (!text) return { id: uid(), name, source: "", bytes };
  if (isNotebook(name))
    try {
      return newDoc(name, text.source);
    } catch {
      // Show a damaged notebook as text, so that it can be repaired.
    }
  return { id: uid(), name, ...text };
}

export const fileBytes = (doc: Doc): Uint8Array =>
  doc.bytes ??
  (doc.cells ? new TextEncoder().encode(serialize(doc)) : encodeText(doc));

// An independent file with the same contents.
export const copyDoc = (doc: Doc, name: string): Doc =>
  doc.cells ? newDoc(name, serialize(doc)) : { ...doc, id: uid(), name };

export const isDamagedNotebook = (doc: Doc) =>
  isNotebook(doc.name) && !doc.cells;

// Files saved before Clover kept line endings apart from the text.
export const upgradeDoc = (doc: Doc): Doc =>
  !doc.cells && !doc.format && doc.source.includes("\r")
    ? { ...doc, ...splitFormat(doc.source) }
    : doc;
