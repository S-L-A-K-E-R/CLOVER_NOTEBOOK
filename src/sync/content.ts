import { serialize, type Doc, type Workspace } from "../model.ts";

export type Content = { text: string; hash: string };

// Comparing hashes tells what changed since the last sync without keeping a
// second copy of every file.
export async function contentOf(text: string): Promise<Content> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  const hash = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return { text, hash };
}

// Notebook outputs stay on the device. Running recreates them, and they would
// turn every run into a change to merge.
export const syncedText = (doc: Doc) => serialize(doc, false);

// Documents are replaced, never modified, so each needs hashing only once.
const known = new WeakMap<Doc, Content>();
export async function readContents(w: Workspace) {
  const result = new Map<string, Content>();
  for (const doc of w.files) {
    let content = known.get(doc);
    if (!content) {
      content = await contentOf(syncedText(doc));
      known.set(doc, content);
    }
    result.set(doc.name, content);
  }
  return result;
}
