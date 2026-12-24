import { newDoc, unique, type Workspace } from "../model.ts";
import { joinFormat } from "../textFormat.ts";
import { insertFile, openTabs } from "../workspace.ts";

// Code from links never goes into the user's own workspaces: there it could end
// up in a commit or be synced, and take part in the user's programs. Examples
// and other people's code are kept apart too, so that neither can change what
// the other does.
export const takesSnippet = (w: Workspace, name: string, official: boolean) =>
  // A second one is called "Examples (2)".
  (w.name === name ||
    (w.name.startsWith(name) &&
      /^ \(\d+\)$/.test(w.name.slice(name.length)))) &&
  !w.repository &&
  // Untrusted code is not synced, so it can't join a workspace that is.
  (official ? !w.untrusted : !w.sync);

/** Shows the snippet, as a new file unless it is there unchanged. */
export function addSnippet(
  w: Workspace,
  { name, code, official }: { name: string; code: string; official: boolean },
): Workspace {
  const same = w.files.find(
    (f) => f.name === name && !f.cells && !f.bytes && joinFormat(f) === code,
  );
  const next = same
    ? openTabs(w, same)
    : insertFile(w, newDoc(unique(name, w.files, w.folders), code));
  return official ? next : { ...next, untrusted: {} };
}

export function trust({ untrusted: _, ...workspace }: Workspace): Workspace {
  return workspace;
}
