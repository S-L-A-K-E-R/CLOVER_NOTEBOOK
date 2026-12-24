import { newDoc, unique, type Doc, type Workspace } from "../model.ts";
import { joinFormat } from "../textFormat.ts";
import { insertFile, openTabs } from "../workspace.ts";

type Snippet = { name: string; code: string; official: boolean };

const holds = (f: Doc, { name, code }: Snippet) =>
  f.name === name && !f.cells && !f.bytes && joinFormat(f) === code;

// Code from links never goes into the user's own workspaces: there it could end
// up in a commit or be synced, and take part in the user's programs. Our
// examples share a workspace. Other people's code always gets a new one, because
// a program can use every file beside it: someone who trusts the file they see
// must not run one that an earlier link left there.
export const takesSnippet = (w: Workspace, name: string, snippet: Snippet) =>
  // A second one is called "Examples (2)".
  (w.name === name ||
    (w.name.startsWith(name) &&
      /^ \(\d+\)$/.test(w.name.slice(name.length)))) &&
  !w.repository &&
  (snippet.official
    ? !w.untrusted
    : w.files.length === 1 && holds(w.files[0], snippet));

/** Shows the snippet, as a new file unless it is there unchanged. */
export function addSnippet(w: Workspace, snippet: Snippet): Workspace {
  const { name, code, official } = snippet;
  const same = w.files.find((f) => holds(f, snippet));
  // The user may have trusted exactly this code before.
  if (same) return openTabs(w, same);
  const next = insertFile(w, newDoc(unique(name, w.files, w.folders), code));
  return official ? next : { ...next, untrusted: {} };
}

export function trust({ untrusted: _, ...workspace }: Workspace): Workspace {
  return workspace;
}
