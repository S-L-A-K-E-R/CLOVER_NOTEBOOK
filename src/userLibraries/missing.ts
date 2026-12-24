import type { Problem } from "../notebook.ts";
import { t } from "../i18n/translate.ts";

// Clang only says that a header is not there. Someone who opens a project on
// another computer also needs to know where it can come from.
export const explainMissingHeaders = (problems: Problem[]) =>
  problems.map((problem) => {
    const [, header] = /^'(.+)' file not found$/.exec(problem.message) ?? [];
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
