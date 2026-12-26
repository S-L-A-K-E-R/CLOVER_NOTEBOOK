import { t } from "../i18n/translate.ts";
import { resolvePath } from "../paths.ts";
import { defineName, isDefine } from "./buildOptions.ts";

// What the user sets for a project. It is a file of the project, so that it
// goes wherever the project goes: to GitHub, into a ZIP and to other people.
export const projectFileName = "clover-project.json";

// A missing field follows the build file of the project.
export type ProjectFile = {
  // Folders to look for headers in, from the folder of this file.
  include?: string[];
  // "NAME" or "NAME=value".
  defines?: string[];
};

const wrong = (field: string, expected: string) =>
  Error(
    t('{manifestName}: "{field}" must be {expected}.', {
      manifestName: projectFileName,
      field,
      expected,
    }),
  );

function parse(text: string): Record<string, unknown> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error(
      t("{manifestName} is not valid JSON.", { manifestName: projectFileName }),
    );
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw Error(
      t("{manifestName} must hold an object in {braces}.", {
        manifestName: projectFileName,
        braces: "{ }",
      }),
    );
  return data as Record<string, unknown>;
}

export function readProjectFile(text: string): ProjectFile {
  const { include, defines } = parse(text);
  const result: ProjectFile = {};
  if (include !== undefined) {
    if (
      !Array.isArray(include) ||
      !include.every((path) => typeof path === "string")
    )
      throw wrong(
        "include",
        t("a list such as {example}", { example: '["include"]' }),
      );
    result.include = include.map((path: string) => resolvePath(path));
  }
  if (defines !== undefined) {
    const list =
      defines && typeof defines === "object" && !Array.isArray(defines)
        ? Object.entries(defines).map(([name, value]) =>
            value === true ? name : `${name}=${value}`,
          )
        : undefined;
    if (!list?.every(isDefine))
      throw wrong(
        "defines",
        t("an object such as {example}", { example: '{ "MAX_ITEMS": 64 }' }),
      );
    result.defines = list;
  }
  return result;
}

/** The new text of the file. Fields that Clover doesn't know stay in it. */
export function writeProjectFile(text: string, settings: ProjectFile) {
  const { include, defines, ...others } = text.trim() ? parse(text) : {};
  const values = defines && typeof defines === "object" ? defines : {};
  const data = {
    ...(settings.include && { include: settings.include }),
    ...(settings.defines && {
      defines: Object.fromEntries(
        settings.defines.map((define) => {
          const name = defineName(define);
          const value = define.slice(name.length + 1);
          // Keeps 64 a number and "64" a text, as the user wrote them.
          const known = (values as Record<string, unknown>)[name];
          if (define === name) return [name, true];
          if (known !== undefined && String(known) === value)
            return [name, known];
          return [name, /^(0|-?[1-9]\d{0,14})$/.test(value) ? +value : value];
        }),
      ),
    }),
    ...others,
  };
  return Object.keys(data).length ? JSON.stringify(data, null, 2) + "\n" : "";
}
