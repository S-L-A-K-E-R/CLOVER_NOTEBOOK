import { useEffect, useState } from "react";
import { isolateCode } from "./isolateCode";
import {
  isRightToLeft,
  languages,
  resolveLanguage,
  type Language,
  type LanguageSetting,
} from "./languages";
import { currentLanguage, setCatalog, type Catalog } from "./translate";

// Only the language in use is downloaded.
const catalogs = import.meta.glob<Catalog>("./catalogs/*.json", {
  import: "default",
});

let wanted: Language = "en";
/** Puts the page in a language. If its catalog can't load, nothing changes. */
export async function switchLanguage(setting: LanguageSetting) {
  const language = resolveLanguage(setting);
  wanted = language;
  const catalog = await catalogs[`./catalogs/${language}.json`]?.();
  // A choice made since then can be ready first.
  if (wanted !== language) return;
  setCatalog(
    language,
    isRightToLeft(language) ? isolateCode(catalog ?? {}) : (catalog ?? {}),
  );
  document.documentElement.lang = languages[language].tag;
  document.documentElement.dir = languages[language].direction;
}

/** Follows the setting, and renders again once the language is ready. */
export function useLanguage(setting: LanguageSetting, onFail: () => void) {
  const [, show] = useState(currentLanguage);
  useEffect(() => {
    switchLanguage(setting).then(() => show(currentLanguage()), onFail);
  }, [setting]);
}
