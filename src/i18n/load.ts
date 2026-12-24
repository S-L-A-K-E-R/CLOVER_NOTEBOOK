import { isolateCode } from "./isolateCode";
import {
  isRightToLeft,
  languages,
  resolveLanguage,
  restoreLanguage,
  type Language,
  type LanguageSetting,
} from "./languages";
import { setCatalog, type Catalog } from "./translate";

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

/**
 * The language of a link such as ?lang=fr, which the home page uses. Removes it
 * from the address, so that a reload or a copied link does not bring it back.
 */
export function takeLinkedLanguage() {
  const address = new URL(location.href);
  const linked = restoreLanguage(address.searchParams.get("lang"));
  if (address.searchParams.has("lang")) {
    address.searchParams.delete("lang");
    history.replaceState(history.state, "", address);
  }
  return linked;
}
