import type { Language } from "../../language.ts";
import {
  cppStandardYears,
  standardYears,
  type CppStandard,
  type Settings,
  type Standard,
} from "../../model.ts";
import { msg } from "../../i18n/translate.ts";

// The ones that most people choose between. Settings has them all.
const c: [Standard, string][] = [
  ["c90", msg("The classic, for very old compilers.")],
  ["c99", msg("Declare variables where you need them.")],
  ["c11", msg("Adds static assertions and generic macros.")],
  ["c17", msg("C11 with corrections. A good choice today.")],
  ["c23", msg("The latest, with nullptr, constexpr and binary numbers.")],
];
const cpp: [CppStandard, string][] = [
  ["c++11", msg("The start of modern C++, with auto and lambdas.")],
  ["c++17", msg("Adds optional values and structured bindings.")],
  ["c++20", msg("Adds concepts, ranges and coroutines.")],
  ["c++23", msg("The latest, with std::print. A good choice today.")],
];

export type Id = Standard | CppStandard;
export type Choice = { id: Id; year?: number; detail?: string };

const gnu = /^gnu/;
export const isGnu = (id: Id) => gnu.test(id);
export const isoOf = (id: Id) => id.replace(gnu, "c") as Id;
/** The same standard with or without the extensions of GCC. */
export const withGnu = (id: Id, on: boolean) =>
  (on ? isoOf(id).replace(/^c/, "gnu") : isoOf(id)) as Id;

const years: Partial<Record<Id, number>> = {
  ...standardYears,
  ...cppStandardYears,
};
/** Includes the current standard, also if few people use it. */
export function choicesFor(language: Language, current: Id): Choice[] {
  const usual: [Id, string][] = language === "c" ? c : cpp;
  const choices: Choice[] = usual.map(([id, detail]) => ({
    id,
    year: years[id],
    detail,
  }));
  const iso = isoOf(current);
  if (!choices.some(({ id }) => id === iso))
    choices.push({ id: iso, year: years[iso] });
  return choices;
}

export const standardOf = (settings: Settings, language: Language): Id =>
  language === "c" ? settings.standard : settings.cppStandard;
