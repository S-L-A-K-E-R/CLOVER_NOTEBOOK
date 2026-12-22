import { definition } from "../editor/definition";
import { indexSymbols, prepareRename } from "../editor/symbols";
import type { Doc } from "../model";
import { err } from "../runtime/protocol";
import { isCEditor } from "../workspace";
import type { Dialog } from "./types";
import type { EditorNavigation } from "./useEditorNavigation";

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
  notify: (message: string) => void;
}) {
  function atSymbol(
    act: (file: Doc, id: string, offset: number) => void,
  ): (id?: string, offset?: number) => void {
    return (
      id = currentId(),
      offset = editors.current.get(id)?.state.selection.main.head,
    ) => {
      if (!file || offset === undefined || !isCEditor(file, id))
        return notify("Select a C symbol first.");
      try {
        act(file, id, offset);
      } catch (error) {
        notify(err(error));
      }
    };
  }
  return {
    goToDefinition: atSymbol((file, id, offset) => {
      const match = definition(file, id, offset, files);
      if (!match) return notify("No workspace definition found here.");
      open(match);
    }),
    findReferences: atSymbol((file, id, offset) => {
      const target = indexSymbols(file).at(id, offset);
      if (!target) return notify("No declaration found in this document.");
      showDialog({ type: "references", doc: file, target });
    }),
    renameSymbol: atSymbol((file, id, offset) => {
      if (busy) return notify("Wait for the current run to finish.");
      const plan = prepareRename(file, id, offset, files);
      showDialog({ type: "rename-symbol", plan });
    }),
  };
}
