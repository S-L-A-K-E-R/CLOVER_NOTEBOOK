// Puts the interface in the chosen language. The English text in the code is also
// the key of its translations, so code stays readable and a text without a
// translation still shows in English. scripts/translations.ts finds the texts by
// the names of these functions, so call them with the text itself.
import { isRightToLeft, type Language } from "./languages.ts";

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

export function setCatalog(next: Language, translations: Catalog) {
  language = next;
  catalog = translations;
  pluralRules = new Intl.PluralRules(next);
}
/** For dates and numbers from Intl, and for sorting. */
export const currentLanguage = () => language;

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
    : // What follows ## tells translators apart two uses of one English word.
      english.split("##")[0];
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
  const text =
    typeof forms === "object"
      ? (forms[pluralRules.select(count)] ?? forms.other)
      : undefined;
  return fill(text ?? (count === 1 ? one : other), { count, ...values });
}
