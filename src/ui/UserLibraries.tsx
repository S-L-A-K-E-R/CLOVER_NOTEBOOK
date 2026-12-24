import { useContext, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LibraryBig,
  LoaderCircle,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { includeLine } from "../catalog";
import { basename } from "../paths";
import type { UserLibrary } from "../userLibraries/library";
import type { LibraryState } from "../workbench/useUserLibraries";
import { IconButton, TextOnly } from "./common";
import { Fold } from "./Fold";
import { plural, t } from "../i18n/translate";

export type UserLibraryCommands = {
  list: UserLibrary[];
  states: Map<string, LibraryState>;
  add: () => void;
  // Gets the latest version from where it came.
  update: (library: UserLibrary) => void;
  check: (library: UserLibrary) => void;
  copy: (library: UserLibrary) => void;
  remove: (library: UserLibrary) => void;
};

export function matchesLibrary(library: UserLibrary, words: string[]) {
  const { name, description, keywords, headers } = library;
  const text = [name, description, ...keywords, ...headers]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

// The libraries that the user added, above those that come with Clover.
export function UserLibrarySection({
  commands,
  words,
  included,
  canInsert,
  insert,
  example,
}: {
  commands: UserLibraryCommands;
  words: string[];
  // Headers that the open file includes.
  included: Set<string>;
  canInsert: boolean;
  insert: (header: string) => void;
  example: (name: string, source: string) => void;
}) {
  const textOnly = useContext(TextOnly);
  const [open, setOpen] = useState(false);
  const [active, expand] = useState("");
  const { list, states } = commands;
  const shown = list.filter((library) => matchesLibrary(library, words));
  if (words.length && !shown.length) return null;
  const isOpen = open || words.length > 0;
  return (
    <section className="user-libraries">
      <div className="catalog-own">
        <button
          className="catalog-group"
          aria-expanded={isOpen}
          onClick={() => setOpen(!open)}
        >
          <LibraryBig />
          {t("Your libraries")}
          <small>{shown.length}</small>
          {textOnly ? (
            <small className="group-action">
              {isOpen ? t("Hide") : t("Show")}
            </small>
          ) : isOpen ? (
            <ChevronDown />
          ) : (
            <ChevronRight />
          )}
        </button>
        <IconButton
          label={t("Add a library")}
          textLabel={t("Add")}
          onClick={() => {
            setOpen(true);
            commands.add();
          }}
        >
          <Plus />
        </IconButton>
      </div>
      <Fold open={isOpen}>
        {!list.length && (
          <div className="catalog-empty">
            {t(
              "Add a C or C++ library from your computer or GitHub. Every workspace in this browser can include it.",
            )}
            <button className="link" onClick={commands.add}>
              {t("Add a library")}
            </button>
          </div>
        )}
        {shown.map((library) => {
          const selected = active === library.name;
          const isIncluded = library.headers.some((h) => included.has(h));
          const state = states.get(library.key);
          return (
            <div
              key={library.name}
              className={"catalog-entry" + (selected ? " selected" : "")}
            >
              <button
                className="catalog-name"
                data-included={isIncluded || undefined}
                aria-expanded={selected}
                onClick={() => expand(selected ? "" : library.name)}
                title={library.description}
              >
                <span>{library.name}</span>
                {typeof state === "object" && (
                  <small className="unavailable">{t("Error")}</small>
                )}
                {isIncluded ? (
                  textOnly ? (
                    <small className="mint">{t("Included")}</small>
                  ) : (
                    <Check aria-label={t("Included")} className="mint" />
                  )
                ) : (
                  library.version && <small>{library.version}</small>
                )}
              </button>
              <Fold open={selected} className="catalog-detail">
                <Details
                  library={library}
                  state={state}
                  {...{ commands, included, canInsert, insert, example }}
                />
              </Fold>
            </div>
          );
        })}
      </Fold>
    </section>
  );
}

function Details({
  library,
  state,
  commands,
  included,
  canInsert,
  insert,
  example,
}: {
  library: UserLibrary;
  state?: LibraryState;
} & Pick<
  Parameters<typeof UserLibrarySection>[0],
  "commands" | "included" | "canInsert" | "insert" | "example"
>) {
  const [chosen, choose] = useState(library.headers[0]);
  const header = library.headers.includes(chosen) ? chosen : library.headers[0];
  const added = included.has(header);
  const [firstExample] = library.examples;
  const facts = [
    library.version && t("Version {version}", { version: library.version }),
    library.license,
    library.language && t("For C++ only"),
    plural(library.headers.length, "{count} header", "{count} headers"),
  ].filter(Boolean);
  return (
    <>
      {library.headers.length > 1 ? (
        <select
          aria-label={t("Header of {name}", { name: library.name })}
          value={header}
          onChange={(e) => choose(e.target.value)}
        >
          {library.headers.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      ) : (
        <code>{includeLine(header)}</code>
      )}
      {library.description && <p>{library.description}</p>}
      <p className="catalog-symbols">{facts.join(" · ")}</p>
      {state === "checking" ? (
        <p role="status">
          <LoaderCircle className="spin" /> {t("Checking that it compiles…")}
        </p>
      ) : state === "works" ? (
        <p role="status" className="mint">
          <Check /> {t("It compiles.")}
        </p>
      ) : (
        state && (
          <div role="status">
            <p className="warning">
              <TriangleAlert />
              {t("It does not compile here:")}
            </p>
            <pre>{state.errors}</pre>
          </div>
        )
      )}
      <div className="catalog-actions">
        <button
          className="border"
          disabled={added || !canInsert}
          title={
            canInsert ? undefined : t("Open a code file, header or notebook")
          }
          onClick={() => insert(header)}
        >
          {added ? <Check /> : <Plus />}
          {added ? t("Included") : t("Add include")}
        </button>
        {firstExample && (
          <button
            className="link"
            onClick={() =>
              example(
                basename(firstExample),
                library.files.find((file) => file.path === firstExample)!
                  .content,
              )
            }
          >
            {t("Open example")}
          </button>
        )}
        <button
          className="link"
          disabled={state === "checking"}
          onClick={() => commands.check(library)}
        >
          {t("Check")}
        </button>
        <button
          className="link"
          title={t("Puts its files in this workspace, to read or change them")}
          onClick={() => commands.copy(library)}
        >
          {t("Copy to workspace")}
        </button>
        {library.origin && (
          <button
            className="link"
            title={t("Gets it again from {path} on GitHub", {
              path: library.origin.path,
            })}
            onClick={() => commands.update(library)}
          >
            {t("Update")}
          </button>
        )}
        <button className="link" onClick={() => commands.remove(library)}>
          {t("Remove")}
        </button>
      </div>
      {library.documentation && (
        <div className="catalog-docs">
          <a href={library.documentation} target="_blank" rel="noreferrer">
            {library.documentation.startsWith("https://github.com/")
              ? t("On GitHub")
              : t("Documentation")}
            <ExternalLink aria-hidden />
          </a>
        </div>
      )}
    </>
  );
}
