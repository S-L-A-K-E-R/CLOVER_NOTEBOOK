import { useContext, useMemo, useState } from "react";
import {
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  ExternalLink,
  FileCode2,
  FlaskConical,
  Gamepad2,
  ListChecks,
  Music,
  Plus,
  Search,
  Sigma,
  TriangleAlert,
} from "lucide-react";
import {
  catalogOf,
  groups,
  included,
  includeLine,
  type Entry,
} from "../catalog";
import { cHeader } from "../cppHeaders";
import { documentation } from "../documentation";
import { languageOf, type Language } from "../language";
import type { Doc } from "../model";
import { isCSource } from "../workspace";
import { TextOnly } from "./common";
import { Fold } from "./Fold";
import { LanguageSwitch } from "./LanguageSwitch";
import {
  matchesLibrary,
  UserLibrarySection,
  type UserLibraryCommands,
} from "./UserLibraries";
import "./libraries.css";
import { t } from "../i18n/translate";

const icons = {
  "Standard C++": FileCode2,
  "Standard C": FileCode2,
  "Data & formats": Database,
  "Data science": ChartNoAxesCombined,
  Mathematics: Sigma,
  "Visuals & games": Gamepad2,
  "Sound & music": Music,
  Testing: FlaskConical,
};
function DocumentationLinks({ entry }: { entry: Entry }) {
  return (
    <div className="catalog-docs">
      {documentation(entry.header).map(({ label, url }) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          title={`${entry.name}: ${t(label)} (${new URL(url).hostname})`}
        >
          {t(label)}
          <ExternalLink aria-hidden />
        </a>
      ))}
    </div>
  );
}

export function Libraries({
  file,
  files,
  c23,
  own,
  insert,
  example,
  check,
}: {
  file?: Doc;
  files: Doc[];
  // Whether C programs are in C23, which has more
  c23: boolean;
  own: UserLibraryCommands;
  insert: (header: string) => void;
  example: (name: string, source: string) => void;
  check: (language: Language, header?: string) => void;
}) {
  const textOnly = useContext(TextOnly);
  const [query, search] = useState("");
  const [active, expand] = useState("");
  const [expanded, setExpanded] = useState<readonly string[]>([]);
  const [searchExpanded, setSearchExpanded] =
    useState<readonly string[]>(groups);
  // The language of the open file, until the user chooses the other one
  const [choice, choose] = useState<{ file?: string; language: Language }>();
  const language =
    choice && choice.file === file?.id
      ? choice.language
      : file
        ? languageOf(file, files)
        : "c";
  const headers = useMemo(() => included(file), [file]);
  const words = query
    .trim()
    .toLowerCase()
    .replace(/[<>"()]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const openGroups = words.length ? searchExpanded : expanded;
  const setOpenGroups = words.length ? setSearchExpanded : setExpanded;
  const matches = catalogOf(language, c23).filter((e) => {
    const haystack = [
      e.header,
      e.name,
      e.group,
      t(e.group),
      e.description,
      t(e.description),
      e.keywords,
      e.edition,
      e.sample?.example,
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
  const canInsert = !!file && isCSource(file);
  return (
    <div className="catalog">
      <label className="catalog-search">
        <Search />
        <input
          type="search"
          aria-label={t("Search libraries")}
          placeholder={t("Header or function")}
          value={query}
          onChange={(e) => {
            search(e.target.value);
            expand("");
            setSearchExpanded(groups);
          }}
        />
      </label>
      <div className="catalog-options">
        <button className="border" onClick={() => check(language)}>
          <ListChecks />
          {t("Check libraries")}
        </button>
        <LanguageSwitch
          label={t("Language of the examples and checks")}
          value={language}
          change={(next) => choose({ file: file?.id, language: next })}
        />
      </div>
      <div className="catalog-list">
        <UserLibrarySection
          commands={own}
          words={words}
          included={headers}
          canInsert={canInsert}
          insert={insert}
          example={example}
        />
        {groups.map((group) => {
          const entries = matches.filter((e) => e.group === group);
          if (!entries.length) return null;
          const open = openGroups.includes(group);
          const Icon = icons[group];
          return (
            <section key={group}>
              <button
                className="catalog-group"
                aria-expanded={open}
                onClick={() =>
                  setOpenGroups(
                    open
                      ? openGroups.filter((g) => g !== group)
                      : [...openGroups, group],
                  )
                }
              >
                <Icon />
                {t(group)}
                <small>{entries.length}</small>
                {textOnly ? (
                  <small className="group-action">
                    {open ? t("Hide") : t("Show")}
                  </small>
                ) : open ? (
                  <ChevronDown />
                ) : (
                  <ChevronRight />
                )}
              </button>
              <Fold open={open}>
                {entries.map((e) => {
                  const added =
                      headers.has(e.header) ||
                      headers.has(cHeader(e.header) ?? ""),
                    selected = active === e.header;
                  return (
                    <div
                      key={e.header}
                      className={
                        "catalog-entry" + (selected ? " selected" : "")
                      }
                    >
                      <button
                        className="catalog-name"
                        data-included={added || undefined}
                        data-unavailable={!!e.blocked || undefined}
                        aria-expanded={selected}
                        onClick={() => expand(selected ? "" : e.header)}
                        title={t(e.description)}
                      >
                        <span>{e.name}</span>
                        {e.blocked ? (
                          <small className="unavailable">
                            {t("Unavailable")}
                          </small>
                        ) : e.limits?.length ? (
                          <small className="warning">{t("Partial")}</small>
                        ) : null}
                        {added ? (
                          textOnly ? (
                            <small className="mint">{t("Included")}</small>
                          ) : (
                            <Check
                              aria-label={t("Included")}
                              className="mint"
                            />
                          )
                        ) : e.blocked ? null : e.edition ? (
                          <small>{e.edition}</small>
                        ) : e.note && !e.limits?.length ? (
                          <small>{t("Subset")}</small>
                        ) : null}
                      </button>
                      <Fold open={selected} className="catalog-detail">
                        <code>{includeLine(e.header)}</code>
                        <p>{t(e.description)}</p>
                        {e.edition && (
                          <p className="catalog-symbols">{e.keywords}</p>
                        )}
                        {e.blocked && (
                          <p className="unavailable">{t(e.blocked)}</p>
                        )}
                        {e.limits?.map((limit) => (
                          <p className="warning" key={limit.reason}>
                            <TriangleAlert />
                            <code>{limit.names!.join(", ")}</code>{" "}
                            {t(limit.reason)}
                          </p>
                        ))}
                        {!e.blocked && (
                          <div className="catalog-actions">
                            <button
                              className="border"
                              disabled={added || !canInsert}
                              title={
                                !canInsert
                                  ? t("Open a code file, header or notebook")
                                  : undefined
                              }
                              onClick={() => insert(e.header)}
                            >
                              {added ? <Check /> : <Plus />}
                              {added ? t("Included") : t("Add include")}
                            </button>
                            {e.sample && (
                              <button
                                className="link"
                                onClick={() =>
                                  example(e.sample!.file, e.sample!.example)
                                }
                              >
                                {t("Open example")}
                              </button>
                            )}
                            <button
                              className="link"
                              onClick={() => check(language, e.header)}
                            >
                              {t("Check")}
                            </button>
                          </div>
                        )}
                        <DocumentationLinks entry={e} />
                      </Fold>
                    </div>
                  );
                })}
              </Fold>
            </section>
          );
        })}
        {!matches.length &&
          !own.list.some((library) => matchesLibrary(library, words)) && (
            <div className="catalog-empty">
              {t("No matching libraries.")}
              <button className="link" onClick={() => search("")}>
                {t("Clear search")}
              </button>
            </div>
          )}
      </div>
    </div>
  );
}
