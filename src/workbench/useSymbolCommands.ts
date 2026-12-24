import { definition } from "../editor/definition";
import { prepareRename, symbolAt } from "../editor/symbols";
import { languageOf } from "../language";
import type { Doc } from "../model";
import { err } from "../runtime/protocol";
import { isCEditor } from "../workspace";
import type { Dialog } from "./types";
import type { EditorNavigation } from "./useEditorNavigation";
import type { Notify } from "../notice";
import { t } from "../i18n/translate.ts";

// Without arguments, each command uses the caret in the current editor.
export function useSymbolCommands({
  file,
  files,
  busy,
  navigation: { editors, currentId, open },
  showDialog,
  notify,
}: {
  file?: Doc;
  files: Doc[];
  busy: boolean;
  navigation: EditorNavigation;
  showDialog: (dialog: Dialog) => void;
  notify: Notify;
}) {
  function atSymbol(
    act: (file: Doc, id: string, offset: number) => void,
  ): (id?: string, offset?: number) => void {
    return (
      id = currentId(),
      offset = editors.current.get(id)?.state.selection.main.head,
    ) => {
      if (
        !file ||
        offset === undefined ||
        !isCEditor(file, id) ||
        languageOf(file, files) !== "c"
      )
        return notify(t("Select a C symbol first."), "hint");
      try {
        act(file, id, offset);
      } catch (error) {
        notify(err(error), "hint");
      }
    };
  }
  return {
    goToDefinition: atSymbol((file, id, offset) => {
      const match = definition(file, id, offset, files);
      if (!match)
        return notify(t("No workspace definition found here."), "hint");
      open(match);
    }),
    findReferences: atSymbol((file, id, offset) => {
      const target = symbolAt(file, id, offset, files);
      showDialog({ type: "references", files, target });
    }),
    renameSymbol: atSymbol((file, id, offset) => {
      if (busy) return notify(t("Wait for the current run to finish."), "hint");
      const plan = prepareRename(file, id, offset, files);
      showDialog({ type: "rename-symbol", plan });
    }),
  };
}
