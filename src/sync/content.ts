import { newDoc, serialize, type Doc, type Workspace } from "../model.ts";
import { blobSha, hashKind, type HashKind } from "./blob.ts";

// How a document becomes a file on GitHub and back. Everything else in this
// folder handles plain bytes, so a new kind of document only needs a change here.

// Notebook outputs stay on the device. They can be recreated by running, and
// would turn every run into a change to merge.
export const toBytes = (doc: Doc) =>
  new TextEncoder().encode(serialize(doc, false));

// Throws if Clover can't open the file.
export function toDoc(path: string, bytes: Uint8Array): Doc {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  return newDoc(path, decoder.decode(bytes));
}

export const sameBytes = (a?: Uint8Array, b?: Uint8Array) =>
  a && b
    ? a.length === b.length && a.every((byte, i) => byte === b[i])
    : a === b;

export type Content = { bytes: Uint8Array; sha: string };
// Documents are replaced, never modified, so each needs hashing only once.
const contents = new WeakMap<Doc, Content>();

export async function readContents(w: Workspace, kind: HashKind) {
  const result = new Map<string, Content>();
  for (const doc of w.files) {
    let content = contents.get(doc);
    if (!content || hashKind(content.sha) !== kind) {
      const bytes = toBytes(doc);
      content = { bytes, sha: await blobSha(bytes, kind) };
      contents.set(doc, content);
    }
    result.set(doc.name, content);
  }
  return result;
}
