import { useContext } from "react";
import { gotoLine } from "@codemirror/search";
import {
  BookOpen,
  CircleX,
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
  commands: c,
}: {
  file?: Doc;
  editing: boolean;
  settings: Settings;
  runner: Runner;
  position: number[];
  commands: Commands;
}) {
  const textOnly = useContext(TextOnly);
  return (
    <footer>
      <button
        className={"term-trigger " + (r.panel ? "on" : "")}
        onClick={c.togglePanel}
      >
        <SquareTerminal />
        Terminal
      </button>
      <button onClick={() => r.show("Problems")} title="Problems">
        {textOnly ? <span>Errors</span> : <CircleX />}
        {r.problems.filter((d) => d.severity === "error").length}
        {textOnly ? <span>Warnings</span> : <TriangleAlert />}
        {r.problems.filter((d) => d.severity === "warning").length}
      </button>
      <button
        className={r.busy ? "busy" : ""}
        onClick={() => (r.busy ? r.show("Terminal") : c.showSettings(1))}
      >
        {r.busy ? <LoaderCircle className="spin" /> : <i className="dot" />}
        {r.busy ? r.status : "Clang 22"}
        <span className="platform">{!r.busy && "· WebAssembly"}</span>
      </button>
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
