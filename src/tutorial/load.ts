import { currentLanguage } from "../i18n/translate";
import program from "./getting-started.c?raw";
import notebook from "./getting-started.md?raw";
import {
  newTutorial,
  withCode,
  withComments,
  type TutorialKind,
} from "./tutorial";

const notebookTexts = import.meta.glob<string>("./translations/*.md", {
  query: "?raw",
  import: "default",
});
const programTexts = import.meta.glob<string>("./translations/program/*.txt", {
  query: "?raw",
  import: "default",
});

/** A new tutorial in the language of the interface, or else in English. */
export async function loadTutorial(kind: TutorialKind) {
  const language = currentLanguage();
  const load =
    kind === "notebook"
      ? notebookTexts[`./translations/${language}.md`]
      : programTexts[`./translations/program/${language}.txt`];
  const translation = await load?.().catch(() => undefined);
  const english = kind === "notebook" ? notebook : program;
  if (!translation) return newTutorial(kind, english);
  const translate = kind === "notebook" ? withCode : withComments;
  return newTutorial(kind, translate(english, translation));
}
