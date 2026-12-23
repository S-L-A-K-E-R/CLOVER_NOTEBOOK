import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Change } from "../repositories/commit";
import { basename, dirname } from "../paths";
import { FileIcon } from "../ui/common";
import { Fold } from "../ui/Fold";
import { Rearrange } from "../ui/Rearrange";
import "./repository.css";
import type { RepositoryState } from "./useRepository";

const marks: Record<Change["kind"], string> = {
  added: "A",
  changed: "M",
  deleted: "D",
  renamed: "R",
};

export function CommitPanel({
  repository: r,
  open,
  chooseRepository,
}: {
  repository: RepositoryState;
  open: (path: string) => void;
  chooseRepository: () => void;
}) {
  const [showSkipped, setShowSkipped] = useState(false);
  const { opened, changes } = r;
  if (!opened)
    return (
      <div className="side-body">
        <p>
          This workspace is not from a GitHub repository. Open one to edit it
          here and commit your changes.
        </p>
        <button className="border" onClick={chooseRepository}>
          Open repository
        </button>
      </div>
    );
  const count = changes.length === 1 ? "1 file" : `${changes.length} files`;
  return (
    <div className="side-body commit-panel">
      <p>
        <a
          href={`https://github.com/${opened.path}/tree/${opened.branch}`}
          target="_blank"
          rel="noreferrer"
        >
          {opened.path}
        </a>{" "}
        · {opened.branch} · {opened.isPrivate ? "Private" : "Public"}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void r.commit();
        }}
      >
        <textarea
          aria-label="Commit message"
          placeholder="Describe your changes"
          rows={3}
          value={r.message}
          onChange={(e) => r.setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
            e.preventDefault();
            // Elsewhere this shortcut runs the program.
            e.stopPropagation();
            e.currentTarget.form?.requestSubmit();
          }}
        />
        {r.connected ? (
          <button
            className="primary"
            disabled={r.committing || !changes.length || !r.message.trim()}
          >
            {r.committing
              ? "Committing…"
              : changes.length
                ? `Commit ${count} to ${opened.branch}`
                : "Commit"}
          </button>
        ) : (
          <>
            <p>
              You can edit and run this repository. To commit, connect a GitHub
              account that may change it.
            </p>
            <button
              type="button"
              className="primary"
              onClick={chooseRepository}
            >
              Connect GitHub
            </button>
          </>
        )}
      </form>
      {r.error && (
        <p className="error" role="alert">
          {r.error}
        </p>
      )}
      {!opened.isPrivate && changes.length > 0 && (
        <p>This repository is public. Anyone can read what you commit.</p>
      )}
      {changes.length ? (
        <div role="list" aria-label="Changed files">
          <Rearrange
            className="commit-files"
            order={changes.map(({ path }) => path).join("\n")}
          >
            {changes.map(({ path, kind, from }) => (
              <div role="listitem" key={path} data-item={path}>
                <button
                  disabled={kind === "deleted"}
                  title={from ? `${from} → ${path}` : path}
                  onClick={() => open(path)}
                >
                  <FileIcon name={path} />
                  <span>{basename(path)}</span>
                  <small>{dirname(path)}</small>
                  <b data-kind={kind} aria-label={kind} title={kind}>
                    {marks[kind]}
                  </b>
                </button>
              </div>
            ))}
          </Rearrange>
        </div>
      ) : (
        <p>No changes since the last commit.</p>
      )}
      {opened.skipped.length > 0 && (
        <>
          <button
            className="commit-skipped"
            aria-expanded={showSkipped}
            onClick={() => setShowSkipped(!showSkipped)}
          >
            {showSkipped ? <ChevronDown /> : <ChevronRight />}
            {opened.skipped.length === 1
              ? "1 file is only on GitHub"
              : `${opened.skipped.length} files are only on GitHub`}
          </button>
          <Fold open={showSkipped}>
            <p>
              Clover can’t open these because of their size, name or type.
              Commits leave them as they are.
            </p>
            <ul>
              {opened.skipped.map((path) => (
                <li key={path}>{path}</li>
              ))}
            </ul>
          </Fold>
        </>
      )}
    </div>
  );
}
