// Puts the interface in the chosen language. The English text in the code is also
// the key of its translations, so code stays readable and a text without a
// translation still shows in English. scripts/translations.ts finds the texts by
// the names of these functions, so call them with the text itself.
import { isRightToLeft, languages, type Language } from "./languages.ts";

type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>>;
/** English text to its translation, or to one form for each kind of number. */
export type Catalog = Record<string, string | PluralForms>;
export type Values = Record<string, string | number>;

type Names<Text extends string> =
  Text extends `${string}{${infer Name}}${infer Rest}`
    ? Name | Names<Rest>
    : never;
// The compiler asks for a value for every {name} in the text.
type Needed<Text extends string> = string extends Text
  ? [values?: Values]
  : [Names<Text>] extends [never]
    ? []
    : [values: Record<Names<Text>, string | number>];

let language: Language = "en";
let catalog: Catalog = {};
let pluralRules = new Intl.PluralRules("en");

const listeners = new Set<() => void>();
export function onLanguageChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function setCatalog(next: Language, translations: Catalog) {
  language = next;
  catalog = translations;
  pluralRules = new Intl.PluralRules(next);
  templates = undefined;
  for (const listener of listeners) listener();
}
export const currentLanguage = () => language;
/**
 * For dates and numbers from Intl. Follows the country of the browser if it uses
 * this language, so that a British reader does not get American dates.
 */
export function locale() {
  const tag =
    navigator.languages.find((l) => l.split("-")[0] === language) ??
    languages[language].tag;
  // Clover writes other numbers itself, always with these digits.
  return language === "ar" ? tag + "-u-nu-latn" : tag;
}
export const formatNumber = (value: number) => value.toLocaleString(locale());

// Keeps a file name or number whole inside a sentence that runs the other way.
const isolate = (value: string | number) =>
  isRightToLeft(language) ? `\u2068${value}\u2069` : String(value);

export const fill = (text: string, values?: Values) =>
  values
    ? text.replace(/\{(\w+)\}/g, (whole, name: string) =>
        name in values ? isolate(values[name]) : whole,
      )
    : text;

/** The translation, before its {names} are filled in. */
export function lookUp(english: string) {
  const translation = catalog[english];
  return typeof translation === "string"
    ? translation
    : // What follows || tells translators apart two uses of one English word.
      english.split("||")[0];
}

/** Translates `t("Rename {file}", { file: name })`. */
export function t<const Text extends string>(
  english: Text,
  ...[values]: Needed<Text>
) {
  return fill(lookUp(english), values as Values | undefined);
}

/**
 * Marks a text that is translated later, by t() where it is shown. Text outside
 * a function needs this, because the language can change after the code loads.
 */
export const msg = <const Text extends string>(english: Text) => english;

/** Translates `plural(files.length, "{count} file", "{count} files")`. */
export function plural(
  count: number,
  one: string,
  other: string,
  values?: Values,
) {
  const forms = catalog[other];
  const [singular, more] = [one, other].map((text) => text.split("||")[0]);
  const text =
    typeof forms === "object"
      ? (forms[pluralRules.select(count)] ?? forms.other)
      : undefined;
  return fill(text ?? (count === 1 ? singular : more), { count, ...values });
}

type Template = { pattern: RegExp; names: string[]; english: string };
let templates: Template[] | undefined;
const findTemplates = () =>
  Object.keys(catalog)
    .filter((english) => /\{\w+\}/.test(english))
    // The text that says most itself fits best.
    .sort((a, b) => literal(b).length - literal(a).length)
    .map((english) => ({
      english,
      names: [...english.matchAll(/\{(\w+)\}/g)].map(([, name]) => name),
      pattern: new RegExp(
        "^" +
          english
            .split(/\{\w+\}/)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join("([^]*)") +
          "$",
      ),
    }));
const literal = (english: string) => english.replace(/\{\w+\}/g, "");

/**
 * Translates a finished English message from a worker. Workers have no catalog,
 * so that they start fast.
 */
export function translateMessage(message: string) {
  if (language === "en") return message;
  if (typeof catalog[message] === "string") return lookUp(message);
  templates ??= findTemplates();
  for (const { english, names, pattern } of templates) {
    const match = literal(english).trim().length > 8 && pattern.exec(message);
    if (match)
      return fill(
        lookUp(english),
        Object.fromEntries(names.map((name, i) => [name, match[i + 1]])),
      );
  }
  return message;
}

// As they are printed on a keyboard of that language.
const keys: Record<string, string> = {
  Ctrl: msg("Ctrl||key"),
  Shift: msg("Shift||key"),
  Enter: msg("Enter||key"),
  Esc: msg("Esc||key"),
  Space: msg("Space||key"),
};
/** Names the keys of a shortcut such as "Ctrl + Shift + F". */
export const keyNames = (shortcut: string) =>
  shortcut.replace(/[A-Z][a-z]+/g, (key) =>
    key in keys ? lookUp(keys[key]) : key,
  );

// Up to three names, and how many more there are.
export function listOf(names: string[]) {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3
    ? t("{files} and {more} more", { files: shown, more: names.length - 3 })
    : shown;
}
