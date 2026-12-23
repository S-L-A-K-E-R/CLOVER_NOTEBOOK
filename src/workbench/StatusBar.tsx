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
import type { Doc, Settings } from "../model";
import { basename } from "../paths";
import type { Runner } from "../runtime/useRunner";
import { encodingName } from "../textFormat";
import { IconButton, TextOnly } from "../ui/common";
import { isRunnable } from "../workspace";
import type { Commands } from "./types";
import type { RepositoryState } from "./useRepository";
import type { SyncStatus } from "./useSync";

const syncLabels: Record<SyncStatus["state"], string> = {
  off: "GitHub",
  syncing: "Syncing…",
  synced: "Synced",
  offline: "Offline",
  failed: "Sync failed",
  elsewhere: "Sync paused",
  reload: "Sync paused",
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
  return file.bytes ? "Binary" : "Text";
}

export function StatusBar({
  file,
  editing,
  settings: s,
  runner: r,
  position,
  sync,
  repository,
  commands: c,
}: {
  file?: Doc;
  editing: boolean;
  settings: Settings;
  runner: Runner;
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
        Terminal
      </button>
      <button title="Problems" onClick={() => c.togglePanel("Problems")}>
        {textOnly ? <span>Errors</span> : <CircleX />}
        {r.problems.filter((d) => d.severity === "error").length}
        {textOnly ? <span>Warnings</span> : <TriangleAlert />}
        {r.problems.filter((d) => d.severity === "warning").length}
      </button>
      <button
        className={r.busy ? "busy" : ""}
        onClick={() => (r.busy ? c.togglePanel("Terminal") : c.showSettings(1))}
      >
        {r.busy ? <LoaderCircle className="spin" /> : <i className="dot" />}
        {r.busy ? r.status : "Clang 22"}
        <span className="platform">{!r.busy && "· WebAssembly"}</span>
      </button>
      {repository.opened ? (
        <button
          className="sync-status"
          title="Changes to commit"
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
          title="Sync with GitHub"
          onClick={() => c.showDialog({ type: "sync" })}
        >
          {syncIcon(sync)}
          {syncLabels[sync.state]}
        </button>
      )}
      <span className="fill" />
      {editing && (
        <>
          <button className="location" onClick={c.editAction(gotoLine)}>
            Ln {position[0]}, Col {position[1]}
          </button>
          <button className="spaces" onClick={() => c.showSettings()}>
            {file && buildFile(file.name)?.tabs ? "Tab size" : "Spaces"}:{" "}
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
            <BookOpen />C Notebook
          </>
        ) : isRunnable(file) ? (
          <>
            <Hash />C
          </>
        ) : (
          file && typeLabel(file)
        )}
      </button>
      <IconButton
        label="Terminal settings"
        textLabel="Settings"
        onClick={() => c.showSettings(2)}
      >
        <PanelBottom />
      </IconButton>
    </footer>
  );
}
