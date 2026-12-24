import {
  BookOpen,
  Bug,
  Clover,
  CodeXml,
  FilePlus2,
  FolderGit2,
  FolderOpen,
  GraduationCap,
  Info,
  Keyboard,
} from "lucide-react";
import type { Workspace } from "../model";
import { basename, dirname } from "../paths";
import { BrandTitle } from "../ui/Brand";
import { FileIcon } from "../ui/common";
import { recentFiles } from "../workspace";
import { guides } from "./guides";
import { repository, sponsoring } from "./links";
import { formatNewsDate } from "./news/files";
import { updates } from "./news/updates";
import type { Commands } from "./types";
import "./start.css";

const recentLimit = 6;
const newsLimit = 3;

// Shown while no file is open.
export function StartPage({
  workspace,
  commands: c,
}: {
  workspace: Workspace;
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
            Write and run C, right in your browser.
          </p>
          <div className="start-actions">
            <button className="primary" onClick={() => c.create()}>
              <FilePlus2 />
              New C file
            </button>
            <button
              className="primary"
              onClick={() => c.create("New notebook")}
            >
              <BookOpen />
              New notebook
            </button>
            <button onClick={c.pickFiles}>
              <FolderOpen />
              Open files
            </button>
            <button onClick={c.showRepositories}>
              <FolderGit2 />
              Open repository
            </button>
          </div>

          <div className="start-columns">
            <section aria-labelledby="start-recent">
              <h3 id="start-recent">Recent files</h3>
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
                <p>The files you open will be listed here.</p>
              )}
            </section>
            <section aria-labelledby="start-guides">
              <h3 id="start-guides">Get started</h3>
              <ul>
                <li>
                  <button onClick={c.openTutorial}>
                    <GraduationCap />
                    <span>Notebook tutorial</span>
                    <small>Small examples to run and change</small>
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
                      <span>{guide.title}</span>
                      <small>{guide.summary}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="start-news" aria-labelledby="start-news">
            <header>
              <h3 id="start-news">What’s new</h3>
              {updates.length > newsLimit && (
                <button onClick={() => c.showDialog({ type: "news" })}>
                  All updates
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
                  <h4>{update.title}</h4>
                  <p>{update.text}</p>
                  <button
                    aria-label={`See more about ${update.title}`}
                    onClick={() => c.showDialog({ type: "news", id })}
                  >
                    See more
                  </button>
                </article>
              ))}
            </div>
          </section>

          <nav className="start-links" aria-label="About Clover Notebook">
            <a href={repository} target="_blank" rel="noreferrer">
              <CodeXml />
              Source on GitHub
            </a>
            <a href={repository + "/issues"} target="_blank" rel="noreferrer">
              <Bug />
              Report a problem
            </a>
            <button onClick={() => c.showDialog({ type: "keys" })}>
              <Keyboard />
              Shortcuts
            </button>
            <button onClick={() => c.showDialog({ type: "about" })}>
              <Info />
              About and credits
            </button>
          </nav>
          <a
            className="start-sponsor"
            href={sponsoring}
            target="_blank"
            rel="noreferrer"
          >
            <Clover />
            <span>
              Your name could grow here. <b>Become the first sponsor</b>
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
