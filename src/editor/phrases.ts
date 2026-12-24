import { EditorState } from "@codemirror/state";
import { currentLanguage, t } from "../i18n/translate.ts";

// The words of CodeMirror's own panels, such as Find and replace.
export const editorPhrases = () =>
  currentLanguage() === "en"
    ? []
    : EditorState.phrases.of({
        Find: t("Find||in a file"),
        Replace: t("Replace||in a file"),
        next: t("next||match"),
        previous: t("previous||match"),
        all: t("all||matches"),
        "match case": t("match case"),
        regexp: t("regexp"),
        "by word": t("by word"),
        replace: t("replace||one match"),
        "replace all": t("replace all"),
        close: t("Close"),
        "current match": t("Current match"),
        "on line": t("on line"),
        "replaced $ matches": t("Matches replaced: {count}", { count: "$" }),
        "replaced match on line $": t("Match replaced on line {line}", {
          line: "$",
        }),
        "Go to line": t("Go to line"),
        go: t("go||to a line"),
        "Folded lines": t("Folded lines"),
        "Unfolded lines": t("Unfolded lines"),
        to: t("to||a line"),
        "folded code": t("folded code"),
        unfold: t("unfold"),
        "Fold line": t("Fold line"),
        "Unfold line": t("Unfold line"),
        Completions: t("Completions"),
        Diagnostics: t("Problems"),
        "No diagnostics": t("No problems reported."),
        "Control character": t("Control character"),
        "Selection deleted": t("Selection deleted"),
      });
