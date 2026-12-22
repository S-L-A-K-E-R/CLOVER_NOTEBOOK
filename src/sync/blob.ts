// The name Git gives to a file's content. Comparing these tells whether two
// devices hold the same file without downloading it.

// Git repositories use one of these. A full hash shows which by its length.
export type HashKind = "SHA-1" | "SHA-256";
export const hashKind = (hash: string): HashKind =>
  hash.length === 64 ? "SHA-256" : "SHA-1";

export async function blobSha(content: string | Uint8Array, kind: HashKind) {
  const bytes =
    typeof content === "string" ? new TextEncoder().encode(content) : content;
  const header = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(header.length + bytes.length);
  all.set(header);
  all.set(bytes, header.length);
  const digest = await crypto.subtle.digest(kind, all);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
