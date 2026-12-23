import { fileBytes } from "../contents.ts";
import { serialize, type Doc, type Workspace } from "../model.ts";
import { blobSha, hashKind, type HashKind } from "./blob.ts";

// Notebook outputs stay on the device. They can be recreated by running, and
// would turn every run into a change to merge.
export const syncedBytes = (doc: Doc) =>
  doc.cells ? new TextEncoder().encode(serialize(doc, false)) : fileBytes(doc);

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
      const bytes = syncedBytes(doc);
      content = { bytes, sha: await blobSha(bytes, kind) };
      contents.set(doc, content);
    }
    result.set(doc.name, content);
  }
  return result;
}
