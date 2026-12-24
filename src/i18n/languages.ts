// The languages of the interface. To add one, add it here and give it a file in
// catalogs/, then run `npm run translations` to fill that file with every text.
type LanguageInfo = {
  // In the language itself, so that people find their own.
  name: string;
  // For the browser, which picks the fitting characters and quotes by it.
  tag: string;
  direction: "ltr" | "rtl";
};
// The home page uses the same ids in its links, as in ?lang=fr.
export const languages = {
  en: { name: "English", tag: "en", direction: "ltr" },
  fr: { name: "Français", tag: "fr", direction: "ltr" },
  es: { name: "Español", tag: "es", direction: "ltr" },
  it: { name: "Italiano", tag: "it", direction: "ltr" },
  de: { name: "Deutsch", tag: "de", direction: "ltr" },
  pt: { name: "Português (Brasil)", tag: "pt-BR", direction: "ltr" },
  ru: { name: "Русский", tag: "ru", direction: "ltr" },
  zh: { name: "简体中文", tag: "zh-Hans", direction: "ltr" },
  ja: { name: "日本語", tag: "ja", direction: "ltr" },
  ko: { name: "한국어", tag: "ko", direction: "ltr" },
  ar: { name: "العربية", tag: "ar", direction: "rtl" },
} satisfies Record<string, LanguageInfo>;

export type Language = keyof typeof languages;
// "auto" follows the browser, until someone chooses a language.
export type LanguageSetting = "auto" | Language;
export const languageIds = Object.keys(languages) as Language[];
/** English is in the code itself. The others have a catalog. */
export const translatedLanguages = languageIds.filter((id) => id !== "en");

export const isRightToLeft = (id: Language) =>
  languages[id].direction === "rtl";

// Saved settings can come from another version, so only accept known values.
export const restoreLanguage = (saved: unknown): LanguageSetting =>
  languageIds.find((id) => id === saved) ?? "auto";

/** The first language of the browser that Clover speaks, such as fr for fr-CA. */
export function preferredLanguage(wanted: readonly string[]): Language {
  for (const tag of wanted) {
    const base = tag.toLowerCase().split("-")[0];
    const match = languageIds.find((id) => id === base);
    if (match) return match;
  }
  return "en";
}

export const resolveLanguage = (
  setting: LanguageSetting,
  wanted: readonly string[] = globalThis.navigator?.languages ?? [],
): Language => (setting === "auto" ? preferredLanguage(wanted) : setting);
