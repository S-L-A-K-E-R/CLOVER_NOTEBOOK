import type { Problem } from "../notebook.ts";
import type { Workspace } from "../model.ts";
import { foldersWith } from "../project/changeProject.ts";
import { t } from "../i18n/translate.ts";

// Clang only says that a header is not there. Someone who opens a project on
// another computer also needs to know where it can come from.
export const explainMissingHeaders = (problems: Problem[], w: Workspace) =>
  problems.map((problem): Problem => {
    const [, header] = /^'(.+)' file not found$/.exec(problem.message) ?? [];
    const folders = header ? foldersWith(w, header) : [];
    if (folders.length && !problem.hint)
      return {
        ...problem,
        hint: t(
          "The project has this header, but the compiler does not look in its folder.",
        ),
        folders,
      };
    return header && !problem.hint
      ? {
          ...problem,
          hint: t(
            "Check the path. If {header} belongs to a library, add that library under Libraries, with + beside Your libraries.",
            { header },
          ),
        }
      : problem;
  });
