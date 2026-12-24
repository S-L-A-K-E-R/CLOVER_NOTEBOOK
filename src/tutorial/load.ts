import { currentLanguage } from "../i18n/translate";
import english from "./getting-started.md?raw";
import { withCode } from "./tutorial";

const translations = import.meta.glob<string>("./translations/*.md", {
  query: "?raw",
  import: "default",
});

/** The tutorial in the language of the interface, or else in English. */
export async function loadTutorial() {
  const file = translations[`./translations/${currentLanguage()}.md`];
  const translation = await file?.().catch(() => undefined);
  return translation ? withCode(english, translation) : english;
}
