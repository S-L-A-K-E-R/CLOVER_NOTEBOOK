import {
  BookOpen,
  Bug,
  CodeXml,
  Compass,
  FilePlus2,
  FolderGit2,
  FolderOpen,
  GraduationCap,
  Info,
  Keyboard,
  Languages,
} from "lucide-react";
import type { Workspace } from "../model";
import { basename, dirname } from "../paths";
import { BrandTitle } from "../ui/Brand";
import { FileIcon } from "../ui/common";
import { recentFiles } from "../workspace";
import { guides } from "./guides";
import { repository } from "./links";
import { formatNewsDate } from "./news/files";
import { updates } from "./news/updates";
import type { Commands } from "./types";
import "./start.css";
import "./tutorial.css";
import { t } from "../i18n/translate";
import type { LanguageSetting } from "../i18n/languages";
import { LanguageSelect } from "../ui/LanguageControl";

const recentLimit = 6;
const newsLimit = 3;

// Shown while no file is open.
export function StartPage({
  workspace,
  language,
  commands: c,
}: {
  workspace: Workspace;
  language: LanguageSetting;
  commands: Commands;
}) {
  const recent = recentFiles(workspace, recentLimit);
  return (
    <div className="empty start-page">
      <div className="start-waves" aria-hidden="true" />
      <div className="start-waves" aria-hidden="true" />
      <div className="start-scroll">
        <div className="start-content">
          <h2>
            <BrandTitle />
          </h2>
          <p className="start-tagline">
            {t("Write and run C and C++, right in your browser.")}
          </p>
          <div className="start-actions">
            <button className="primary" onClick={() => c.create()}>
              <FilePlus2 />
              {t("New C file")}
            </button>
            <button
              className="primary"
              onClick={() => c.create("New C++ file")}
            >
              <FilePlus2 />
              {t("New C++ file")}
            </button>
            <button
              className="primary"
              onClick={() => c.create("New notebook")}
            >
              <BookOpen />
              {t("New notebook")}
            </button>
            <button onClick={c.pickFiles}>
              <FolderOpen />
              {t("Open files")}
            </button>
            <button onClick={c.showRepositories}>
              <FolderGit2 />
              {t("Open repository")}
            </button>
          </div>

          <div className="start-columns">
            <section aria-labelledby="start-recent">
              <h3 id="start-recent">{t("Recent files")}</h3>
              {recent.length ? (
                <ul>
                  {recent.map((f) => (
                    <li key={f.id}>
                      <button title={f.name} onClick={() => c.open({ doc: f })}>
                        <FileIcon name={f.name} />
                        <span>{basename(f.name)}</span>
                        <small>{dirname(f.name)}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t("The files you open will be listed here.")}</p>
              )}
            </section>
            <section aria-labelledby="start-guides">
              <h3 id="start-guides">{t("Get started")}</h3>
              <ul>
                <li className="tutorial">
                  <button onClick={() => c.openTutorial("program")}>
                    <GraduationCap />
                    <span>{t("Source file tutorial")}</span>
                    <small>{t("A small program to run and change")}</small>
                  </button>
                </li>
                <li className="tutorial">
                  <button onClick={() => c.openTutorial("notebook")}>
                    <GraduationCap />
                    <span>{t("Notebook tutorial")}</span>
                    <small>{t("Small examples to run and change")}</small>
                  </button>
                </li>
                <li>
                  <button onClick={c.startTour}>
                    <Compass />
                    <span>{t("Guided tour")}</span>
                    <small>{t("See where everything is")}</small>
                  </button>
                </li>
                {guides.map((guide) => (
                  <li key={guide.id}>
                    <button
                      onClick={() =>
                        c.showDialog({ type: "guide", id: guide.id })
                      }
                    >
                      <guide.icon />
                      <span>{t(guide.title)}</span>
                      <small>{t(guide.summary)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="start-news" aria-labelledby="start-news">
            <header>
              <h3 id="start-news">{t("What’s new")}</h3>
              {updates.length > newsLimit && (
                <button onClick={() => c.showDialog({ type: "news" })}>
                  {t("All updates")}
                </button>
              )}
            </header>
            <div>
              {updates.slice(0, newsLimit).map(({ id, Banner, ...update }) => (
                <article key={id}>
                  <Banner />
                  <time dateTime={update.date}>
                    {formatNewsDate(update.date)}
                  </time>
                  <h4 dir="auto">{update.title}</h4>
                  <p dir="auto">{update.text}</p>
                  <button
                    aria-label={t("See more about {title}", {
                      title: update.title,
                    })}
                    onClick={() => c.showDialog({ type: "news", id })}
                  >
                    {t("See more")}
                  </button>
                </article>
              ))}
            </div>
          </section>

          <nav className="start-links" aria-label={t("About Clover Notebook")}>
            <a href={repository} target="_blank" rel="noreferrer">
              <CodeXml />
              {t("Source on GitHub")}
            </a>
            <a href={repository + "/issues"} target="_blank" rel="noreferrer">
              <Bug />
              {t("Report a problem")}
            </a>
            <button onClick={() => c.showDialog({ type: "keys" })}>
              <Keyboard />
              {t("Shortcuts")}
            </button>
            <button onClick={() => c.showDialog({ type: "about" })}>
              <Info />
              {t("About and credits")}
            </button>
            <label title={t("Language")}>
              <Languages />
              <LanguageSelect
                language={language}
                change={(language) => c.changeSettings({ language })}
              />
            </label>
          </nav>
        </div>
      </div>
    </div>
  );
}
