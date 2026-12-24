import {
  clangSymbolAt,
  needsClang,
  prepareClangRename,
  type Understand,
} from "../editor/clangSymbols";
import { definition, definitionOf } from "../editor/definition";
import { prepareRename, symbolAt } from "../editor/symbols";
import type { Doc } from "../model";
import { err } from "../runtime/protocol";
import { isCEditor } from "../workspace";
import type { Dialog } from "./types";
import type { EditorNavigation } from "./useEditorNavigation";
import type { Notify } from "../notice";
import { t } from "../i18n/translate.ts";

// Clang can need a moment, above all the first time.
const sayAfter = 600;

// Without arguments, each command uses the caret in the current editor.
export function useSymbolCommands({
  file,
  files,
  busy,
  understand,
  navigation: { editors, currentId, open },
  showDialog,
  notify,
}: {
  file?: Doc;
  files: Doc[];
  busy: boolean;
  understand: Understand;
  navigation: EditorNavigation;
  showDialog: (dialog: Dialog) => void;
  notify: Notify;
}) {
  function atSymbol(
    act: (file: Doc, id: string, offset: number) => void | Promise<void>,
  ): (id?: string, offset?: number) => void {
    return async (
      id = currentId(),
      offset = editors.current.get(id)?.state.selection.main.head,
    ) => {
      if (!file || offset === undefined || !isCEditor(file, id))
        return notify(t("Select a C or C++ symbol first."), "hint");
      const timer = window.setTimeout(
        () => notify(t("Reading your code…"), "hint"),
        sayAfter,
      );
      try {
        await act(file, id, offset);
      } catch (error) {
        notify(err(error), "hint");
      } finally {
        clearTimeout(timer);
      }
    };
  }
  return {
    goToDefinition: atSymbol(async (file, id, offset) => {
      const match = needsClang(file, files)
        ? definitionOf(
            await clangSymbolAt(file, id, offset, files, understand),
            file,
            files,
          )
        : definition(file, id, offset, files);
      if (!match)
        return notify(t("No workspace definition found here."), "hint");
      open(match);
    }),
    findReferences: atSymbol(async (file, id, offset) => {
      const target = needsClang(file, files)
        ? await clangSymbolAt(file, id, offset, files, understand)
        : symbolAt(file, id, offset, files);
      showDialog({ type: "references", files, target });
    }),
    renameSymbol: atSymbol(async (file, id, offset) => {
      if (busy) return notify(t("Wait for the current run to finish."), "hint");
      const plan = needsClang(file, files)
        ? await prepareClangRename(file, id, offset, files, understand)
        : prepareRename(file, id, offset, files);
      showDialog({ type: "rename-symbol", plan });
    }),
  };
}
