import { useContext, type MouseEvent } from "react";
import {
  CloudCheck,
  Download,
  MoreHorizontal,
  Plus,
  TriangleAlert,
  X,
} from "lucide-react";
import type { Doc, Workspace } from "../model";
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
  return (
    <div className="tabline">
      <Rearrange className="tabs" order={w.tabs.join()}>
        {w.tabs
          .map((id) => w.files.find((f) => f.id === id)!)
          .filter(Boolean)
          .map((f) => (
            <div
              key={f.id}
              data-item={f.id}
              className={"tab " + (f === file ? "current" : "")}
              onContextMenu={(e) => fileMenu(e, [f])}
              onAuxClick={(e) => {
                if (e.button === 1) c.closeTabs([f]);
              }}
            >
              <button onClick={() => c.open({ doc: f })}>
                <FileIcon name={f.name} />
                {f.name}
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
        onClick={(e) => menuAt("add", menus.File.slice(0, 3), e)}
      >
        <Plus />
      </IconButton>
      <span className="fill" />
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
