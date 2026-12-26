import { useContext } from "react";
import { gotoLine } from "@codemirror/search";
import {
  BookOpen,
  CircleX,
  Cloud,
  CloudCheck,
  CloudOff,
  GitBranch,
  Hash,
  LoaderCircle,
  PanelBottom,
  SquareTerminal,
  TriangleAlert,
} from "lucide-react";
import { buildFile } from "../editor/buildFiles";
import { languageNames, type Language } from "../language";
import type { Doc, Settings } from "../model";
import { basename } from "../paths";
import type { Runner } from "../runtime/useRunner";
import type { Problem } from "../notebook";
import { encodingName } from "../textFormat";
import { IconButton, TextOnly } from "../ui/common";
import { isRunnable } from "../workspace";
import type { Commands } from "./types";
import type { RepositoryState } from "./useRepository";
import type { SyncStatus } from "./useSync";
import { msg, t } from "../i18n/translate";

const syncLabels: Record<SyncStatus["state"], string> = {
  off: "GitHub",
  syncing: msg("Syncing…"),
  synced: msg("Synced"),
  offline: msg("Offline"),
  failed: msg("Sync failed"),
  elsewhere: msg("Sync paused"),
  reload: msg("Sync paused"),
};
function syncIcon({ state }: SyncStatus) {
  if (state === "syncing") return <LoaderCircle className="spin" />;
  if (state === "synced") return <CloudCheck />;
  if (state === "failed") return <TriangleAlert />;
  return state === "off" ? <Cloud /> : <CloudOff />;
}

// "TOML", or "Text" for names such as LICENSE and .gitignore.
function typeLabel(file: Doc) {
  const build = !file.bytes && buildFile(file.name);
  if (build) return build.label;
  const name = basename(file.name);
  const dot = name.lastIndexOf(".");
  if (dot > 0) return name.slice(dot + 1).toUpperCase();
  return file.bytes ? t("Binary") : t("Text");
}

export function StatusBar({
  file,
  language,
  editing,
  settings: s,
  runner: r,
  problems,
  position,
  sync,
  repository,
  commands: c,
}: {
  file?: Doc;
  language: Language;
  editing: boolean;
  settings: Settings;
  runner: Runner;
  problems: Problem[];
  position: number[];
  sync: SyncStatus;
  repository: RepositoryState;
  commands: Commands;
}) {
  const textOnly = useContext(TextOnly);
  return (
    <footer>
      <button
        className={"term-trigger " + (r.panel ? "on" : "")}
        onClick={() => c.togglePanel()}
      >
        <SquareTerminal />
        {t("Terminal")}
      </button>
      <button title={t("Problems")} onClick={() => c.togglePanel("Problems")}>
        {textOnly ? <span>{t("Errors")}</span> : <CircleX />}
        {problems.filter((d) => d.severity === "error").length}
        {textOnly ? <span>{t("Warnings")}</span> : <TriangleAlert />}
        {problems.filter((d) => d.severity === "warning").length}
      </button>
      <button
        className={r.busy ? "busy" : ""}
        onClick={() => (r.busy ? c.togglePanel("Terminal") : c.showSettings(1))}
      >
        {r.busy && !r.debugging?.stopped ? (
          <LoaderCircle className="spin" />
        ) : (
          <i className="dot" />
        )}
        {r.busy ? r.status : "Clang 22"}
        <span className="platform">{!r.busy && "· WebAssembly"}</span>
      </button>
      {repository.opened ? (
        <button
          className="sync-status"
          title={t("Changes to commit")}
          onClick={() => c.toggleSide("Commit")}
        >
          <GitBranch />
          {repository.opened.branch}
          {repository.changes.length > 0 && ` · ${repository.changes.length}`}
        </button>
      ) : (
        <button
          className={
            sync.state === "failed" ? "sync-status error" : "sync-status"
          }
          title={t("Sync with GitHub")}
          onClick={() => c.showDialog({ type: "sync" })}
        >
          {syncIcon(sync)}
          {t(syncLabels[sync.state])}
        </button>
      )}
      <span className="fill" />
      {editing && (
        <>
          <button className="location" onClick={c.editAction(gotoLine)}>
            {t("Ln {line}, Col {column}", {
              line: position[0],
              column: position[1],
            })}
          </button>
          <button className="spaces" onClick={() => c.showSettings()}>
            {file && buildFile(file.name)?.tabs ? t("Tab size") : t("Spaces")}:{" "}
            {s.indent}
          </button>
          <span className="utf">
            {file?.format?.eol && "CRLF · "}
            {file ? encodingName(file) : "UTF-8"}
          </span>
        </>
      )}
      <button onClick={() => c.showSettings(1)}>
        {file?.cells ? (
          <>
            <BookOpen />
            {language === "c++" ? t("C++ Notebook") : t("C Notebook")}
          </>
        ) : isRunnable(file) ? (
          <>
            <Hash />
            {languageNames[language]}
          </>
        ) : (
          file && typeLabel(file)
        )}
      </button>
      <IconButton
        label={t("Terminal settings")}
        textLabel={t("Settings")}
        onClick={() => c.showSettings(2)}
      >
        <PanelBottom />
      </IconButton>
    </footer>
  );
}
