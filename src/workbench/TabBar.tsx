import { useContext, type MouseEvent } from "react";
import {
  CloudCheck,
  Download,
  MoreHorizontal,
  Plus,
  TriangleAlert,
  Waypoints,
  X,
} from "lucide-react";
import { canMap } from "../codeMap/model";
import type { Doc, Workspace } from "../model";
import { basename, dirname } from "../paths";
import { FileIcon, IconButton, TextOnly } from "../ui/common";
import { Rearrange } from "../ui/Rearrange";
import type { MenuAt } from "./Menu";
import type { Commands, Menus } from "./types";
import type { Autosave } from "./useAutosave";

export function TabBar({
  workspace: w,
  file,
  save,
  menus,
  menuAt,
  fileMenu,
  commands: c,
}: {
  workspace: Workspace;
  file?: Doc;
  save: Autosave;
  menus: Menus;
  menuAt: MenuAt;
  fileMenu: (e: MouseEvent, files: Doc[]) => void;
  commands: Commands;
}) {
  const textOnly = useContext(TextOnly);
  const open = w.tabs.flatMap((id) => w.files.find((f) => f.id === id) ?? []);
  // Show the folder only when two open files share a name.
  const ambiguous = (f: Doc) =>
    open.some((g) => g !== f && basename(g.name) === basename(f.name));
  return (
    <div className="tabline">
      <Rearrange className="tabs" order={w.tabs.join()}>
        {open.map((f) => (
          <div
            key={f.id}
            data-item={f.id}
            className={"tab " + (f === file ? "current" : "")}
            onContextMenu={(e) => fileMenu(e, [f])}
            onAuxClick={(e) => {
              if (e.button === 1) c.closeTabs([f]);
            }}
          >
            <button title={f.name} onClick={() => c.open({ doc: f })}>
              <FileIcon name={f.name} />
              {basename(f.name)}
              {ambiguous(f) && (
                <small>{dirname(f.name) || "Workspace root"}</small>
              )}
            </button>
            <IconButton
              label={"Close " + f.name}
              textLabel="Close"
              onClick={() => c.closeTabs([f])}
            >
              <X />
            </IconButton>
          </div>
        ))}
      </Rearrange>
      <IconButton
        label="New…"
        textLabel="New"
        className="add-tab"
        onClick={(e) => menuAt("add", menus.File.slice(0, 4), e)}
      >
        <Plus />
      </IconButton>
      <span className="fill" />
      {canMap(file) && (
        <button
          aria-label="Code map"
          title="Code map"
          className="open-code-map"
          onClick={() => c.codeMap()}
        >
          <Waypoints />
          <span>{textOnly ? "Map" : "Code map"}</span>
        </button>
      )}
      <span
        ref={save.badgeRef}
        className={save.healthy ? "saved" : "saved error"}
        aria-busy={save.dirty && save.healthy}
        title={
          save.status === "Saved locally"
            ? "Changes are saved automatically in this browser"
            : save.status
        }
      >
        {save.healthy ? <CloudCheck /> : <TriangleAlert />}
        <span>
          {textOnly && save.status === "Saved locally" ? "Saved" : save.status}
        </span>
      </span>
      <IconButton
        label="Download file"
        textLabel="Download"
        title="Download file (Ctrl+Shift+S)"
        disabled={!file}
        onClick={() => c.exportFile()}
      >
        <Download />
      </IconButton>
      <IconButton
        label="File actions"
        textLabel="Actions"
        onClick={(e) =>
          file ? fileMenu(e, [file]) : menuAt("File", menus.File, e, true)
        }
      >
        <MoreHorizontal />
      </IconButton>
    </div>
  );
}
