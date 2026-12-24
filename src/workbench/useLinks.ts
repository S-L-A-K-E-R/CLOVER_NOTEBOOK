import { useEffect, useRef, useState } from "react";
import {
  readCodeLink,
  repositoryHash,
  type RepositoryLink,
  type SnippetLink,
} from "../links/link";
import { isOfficialExample } from "../links/official";
import { addSnippet, takesSnippet } from "../links/place";
import type { Doc, Workspace } from "../model";
import type { Notify } from "../notice";
import type { Project } from "../storage";
import { emptyWorkspace, freeWorkspaceName } from "../workspace";
import { t } from "../i18n/translate";
import type { RepositoryState } from "./useRepository";

type OpenedLink =
  RepositoryLink | (SnippetLink & { official: boolean }) | { type: "damaged" };

// The link that Clover was opened with, or that the same tab was sent to later.
// It lives above the workbench, which starts over with every link.
export function useOpenedLink() {
  const [link, setLink] = useState<OpenedLink>();
  useEffect(() => {
    let latest = 0;
    async function read() {
      const found = readCodeLink(location.hash);
      if (!found) return;
      const id = ++latest;
      // Otherwise the same link would do nothing when it is clicked again.
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
      if (found === "damaged") return setLink({ type: "damaged" });
      if (found.type === "repository") return setLink(found);
      const official = await isOfficialExample(found.name, found.code);
      if (id === latest) setLink({ ...found, official });
    }
    void read();
    addEventListener("hashchange", read);
    return () => {
      latest = -1;
      removeEventListener("hashchange", read);
    };
  }, []);
  return { link, clearLink: () => setLink(undefined) };
}
export type LinkState = ReturnType<typeof useOpenedLink>;

// Opens the code of a link, in a workspace of its own.
export function useLinks({
  opened: { link, clearLink },
  ready,
  repository,
  busy,
  projects,
  showSnippet,
  showOpening,
  notify,
}: {
  opened: LinkState;
  // Whether the user's GitHub keys are known.
  ready: boolean;
  repository: RepositoryState;
  busy: boolean;
  // All of them as they are now, the current one first.
  projects: () => Project[];
  showSnippet: (project: Project, replaces?: Project) => void;
  // Shows a window with the progress, or closes it.
  showOpening: (link?: RepositoryLink) => void;
  notify: Notify;
}) {
  const next = useRef(open);
  next.current = open;
  useEffect(() => {
    if (!link || (link.type === "repository" && !ready)) return;
    clearLink();
    next.current(link);
  }, [link, ready]);

  function open(link: OpenedLink) {
    if (link.type === "damaged") return damaged();
    if (link.type === "repository") return void openRepository(link);
    if (busy) return notify(t("Finish or stop the current run first."), "hint");
    const all = projects();
    const name = link.official ? t("Examples") : t("Shared code");
    const found = all.find(({ workspace }) =>
      takesSnippet(workspace, name, link.official),
    );
    const before =
      found?.workspace ??
      emptyWorkspace(
        freeWorkspaceName(
          name,
          all.map(({ workspace }) => workspace.name),
        ),
      );
    let workspace: Workspace;
    try {
      workspace = addSnippet(before, link);
    } catch {
      return damaged();
    }
    showSnippet({ workspace, versions: found?.versions ?? [] }, found);
  }
  async function openRepository(link: RepositoryLink) {
    repository.cancelOpening();
    showOpening(link);
    if (await repository.open(link.path, { link })) showOpening();
  }
  const damaged = () =>
    notify(t("This link is incomplete, so nothing was opened."), "error");
  return { openRepository };
}

/** Copies a link to a repository or one of its files, if others can open it. */
export function linkCopier(
  { repository }: Workspace,
  file: Doc | undefined,
  notify: Notify,
) {
  if (!repository || repository.isPrivate) return;
  if (file && !Object.hasOwn(repository.files, file.name)) return;
  const { path, branch } = repository;
  return async () => {
    const link = new URL("./", document.baseURI);
    link.hash = repositoryHash({ path, branch, file: file?.name });
    try {
      await navigator.clipboard.writeText(link.href);
      notify(
        t("Copied the link. It opens what is on GitHub, not what you changed."),
      );
    } catch {
      notify(
        t("Clipboard unavailable. Allow clipboard access and try again."),
        "error",
      );
    }
  };
}
