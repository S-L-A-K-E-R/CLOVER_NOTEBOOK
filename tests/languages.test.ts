import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { isolateCode } from "../src/i18n/isolateCode.ts";
import {
  languageIds,
  preferredLanguage,
  resolveLanguage,
  restoreLanguage,
  translatedLanguages,
} from "../src/i18n/languages.ts";
import { plural, setCatalog, t } from "../src/i18n/translate.ts";
import {
  problems,
  readCatalog,
  sources,
  textsIn,
} from "../scripts/translations.ts";

afterEach(() => setCatalog("en", {}));

test("follows the browser until a language is chosen", () => {
  assert.equal(preferredLanguage(["fr-CA", "en"]), "fr");
  assert.equal(preferredLanguage(["nl", "zh-TW"]), "zh");
  assert.equal(preferredLanguage(["nl"]), "en");
  assert.equal(resolveLanguage("auto", ["ar-EG"]), "ar");
  assert.equal(resolveLanguage("en", ["ar-EG"]), "en");
});

test("keeps a saved language and replaces an unknown one", () => {
  for (const id of languageIds) assert.equal(restoreLanguage(id), id);
  assert.equal(restoreLanguage("tlh"), "auto");
  assert.equal(restoreLanguage(undefined), "auto");
});

test("translates, fills in names and falls back to English", () => {
  assert.equal(t("Rename {file}", { file: "a.c" }), "Rename a.c");
  setCatalog("fr", { "Rename {file}": "Renommer {file}" });
  assert.equal(t("Rename {file}", { file: "{file}" }), "Renommer {file}");
  assert.equal(t("Not there"), "Not there");
  assert.equal(t("Open||adjective"), "Open");
});

test("picks the plural form of each language", () => {
  const files = (count: number) =>
    plural(count, "{count} file", "{count} files");
  assert.deepEqual([0, 1, 2].map(files), ["0 files", "1 file", "2 files"]);
  setCatalog("ru", {
    "{count} files": {
      one: "{count} файл",
      few: "{count} файла",
      many: "{count} файлов",
      other: "{count} файла",
    },
  });
  assert.deepEqual([1, 3, 5, 21].map(files), [
    "1 файл",
    "3 файла",
    "5 файлов",
    "21 файл",
  ]);
});

test("keeps names and code in one piece in Arabic", () => {
  setCatalog(
    "ar",
    isolateCode({ "Rename {file}": "أعد تسمية {file}", c: "ملف .c" }),
  );
  assert.equal(
    t("Rename {file}", { file: "a.c" }),
    "أعد تسمية \u2068a.c\u2069",
  );
  assert.equal(t("c"), "ملف \u2066.c\u2069");
  const tags = { a: "<b>نص</b> {name}" };
  assert.deepEqual(isolateCode(tags), tags);
});

test("finds the texts in code", () => {
  const code = `t("One"); t(a ? "Two" : "Three"); msg("Four" + " five");
    plural(n, "{count} a", "{count} b"); rich("<b>Six</b>"); other("No");`;
  assert.deepEqual(
    textsIn("example.ts", code).map(({ english }) => english),
    ["One", "Two", "Three", "Four five", "{count} b", "<b>Six</b>"],
  );
});

test("reports missing, unused and broken translations", () => {
  const texts = [
    { english: "Hi {name}", at: "" },
    { english: "Bye", at: "" },
  ];
  assert.deepEqual(problems("fr", texts, { "Hi {name}": "Salut", Old: "x" }), [
    "unused: Old",
    "different {names} or <tags>: Hi {name} ()",
    "missing: Bye ()",
  ]);
});

// When this fails, run `npm run translations -- --fix` and fill in the catalogs.
test("every text has a translation in every language", () => {
  const texts = sources().flatMap((file) => textsIn(file));
  for (const language of translatedLanguages)
    assert.deepEqual(
      problems(language, texts, readCatalog(language)),
      [],
      language,
    );
});
