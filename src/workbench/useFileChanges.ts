import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { goToChange, noChanges, type ChangeCounts } from "../editor/changes";
import type { Doc, Workspace } from "../model";
import type { Notify } from "../notice";
import { basename } from "../paths";
import type { Change } from "../repositories/commit";
import { comparedTexts } from "../repositories/compare";
import { err } from "../runtime/protocol";
import type { Editors } from "../ui/editors";
import type { RepositoryState } from "./useRepository";
import { t } from "../i18n/translate";

export type ShownChanges = {
  id: string;
  // The earlier path of a renamed file.
  from?: string;
  // The file in the last commit, or null if it is new.
  committed: Doc | null;
};

// Shows what changed in a file since the last commit, once the user clicks it in
// the Commit panel.
export function useFileChanges({
  repository,
  workspace,
  file,
  running,
  editors,
  open,
  showDeleted,
  notify,
}: {
  repository: RepositoryState;
  workspace: Workspace;
  file?: Doc;
  running: boolean;
  editors: RefObject<Editors>;
  // Opens a file as text.
  open: (doc: Doc) => void;
  showDeleted: (committed: Doc) => void;
  notify: Notify;
}) {
  const [chosen, setChosen] = useState<ShownChanges>();
  const [loading, setLoading] = useState<string>();
  const [counts, setCounts] = useState(noChanges);
  // Only the last click counts, however long each download takes.
  const request = useRef(0);
  const live = useRef(workspace);
  live.current = workspace;
  const hide = () => {
    request.current++;
    setLoading(undefined);
    setChosen(undefined);
  };

  // After a commit, or after getting changes, the comparison is out of date.
  const { opened } = repository;
  const base = opened && `${opened.id} ${opened.branch} ${opened.commit}`;
  useEffect(() => hide, [base]);

  async function show({ path, from, kind }: Change) {
    const doc = workspace.files.find(({ name }) => name === path);
    if (kind !== "deleted") {
      if (!doc) return;
      open(doc);
    }
    hide();
    const clicked = request.current;
    const notText = () =>
      notify(
        t("{name} is not text, so Clover can’t show what changed in it.", {
          name: basename(path),
        }),
        "hint",
      );
    if (doc?.bytes) return notText();
    let committed: Doc | null = null;
    if (kind !== "added") {
      setLoading(path);
      try {
        committed = await repository.readCommitted(from ?? path);
      } catch (problem) {
        if (clicked === request.current)
          notify(
            t("Can’t show what changed. {problem}", { problem: err(problem) }),
            "error",
          );
        return;
      } finally {
        if (clicked === request.current) setLoading(undefined);
      }
      if (clicked !== request.current) return;
      if (committed.bytes) return notText();
    }
    if (kind === "deleted") return showDeleted(committed!);
    // The user may have gone on to another file during the download.
    if (doc && live.current.active === doc.id)
      setChosen({ id: doc.id, from, committed });
  }

  // Runs after the editor has marked the changes.
  useEffect(() => {
    const view = chosen && editors.current.get(chosen.id);
    if (view) goToChange(view, "first");
  }, [chosen]);

  const current = chosen?.id === file?.id ? chosen : undefined;
  // The results of a run appear in the notebook itself.
  useEffect(() => {
    if (running && file?.cells) hide();
  }, [running]);

  const before = useMemo(
    () =>
      current && file
        ? comparedTexts(current.committed, file).before
        : undefined,
    // The text of the user's file is of no interest here, only its type.
    [current, !!file?.cells],
  );
  return {
    shown: useMemo(() => current && { ...current, before }, [current, before]),
    counts,
    setCounts: useCallback(
      (next: ChangeCounts) =>
        setCounts((old) =>
          old.added === next.added &&
          old.edited === next.edited &&
          old.removed === next.removed
            ? old
            : next,
        ),
      [],
    ),
    loading,
    show,
    hide,
    // A place in a notebook can only be shown in the notebook itself.
    leaveNotebook: (opened: Doc) => {
      if (opened.cells) hide();
    },
  };
}
