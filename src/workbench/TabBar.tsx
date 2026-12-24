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
import { basename, dirname } from "../paths";
import { FileIcon, IconButton, TextOnly } from "../ui/common";
import { arrowDirection } from "../ui/direction";
import { Rearrange } from "../ui/Rearrange";
import { moveTabs, nextTabPlace } from "../workspace";
import type { MenuAt } from "./Menu";
import type { Commands, Menus } from "./types";
import type { Autosave } from "./useAutosave";
import { useTabDrag } from "./useTabDrag";
import { useTabSelection } from "./useTabSelection";
import "./tabs.css";
import { t } from "../i18n/translate";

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
  const selection = useTabSelection(open, w.active);
  const { drop, start, bar } = useTabDrag(
    (files, before) => moveTabs(w, files, before) !== w,
    c.moveTabs,
  );
  const tabClass = (f: Doc) =>
    [
      "tab",
      f === file && "current",
      selection.has(f) && "selected",
      drop?.files.some((g) => g.id === f.id) && "dragged",
      drop?.before === f.id && "drop-before",
      drop?.before === null && f === open.at(-1) && "drop-after",
    ]
      .filter(Boolean)
      .join(" ");
  return (
    <div className="tabline" {...bar}>
      <Rearrange className="tabs" order={w.tabs.join()}>
        {open.map((f) => (
          <div
            key={f.id}
            data-item={f.id}
            className={tabClass(f)}
            draggable
            onDragStart={(e) => start(e, selection.group(f))}
            onContextMenu={(e) => fileMenu(e, selection.group(f))}
            onAuxClick={(e) => {
              if (e.button === 1) c.closeTabs([f]);
            }}
          >
            <button
              title={f.name}
              aria-pressed={selection.selecting ? selection.has(f) : undefined}
              onClick={(e) => {
                if (e.shiftKey || e.ctrlKey || e.metaKey)
                  return selection.toggle(f, e.shiftKey);
                selection.clear();
                c.open({ doc: f });
              }}
              onKeyDown={(e) => {
                const arrow = arrowDirection(e.key);
                if (!arrow || !e.shiftKey || !(e.ctrlKey || e.metaKey)) return;
                e.preventDefault();
                const files = selection.group(f);
                c.moveTabs(
                  files,
                  nextTabPlace(
                    w,
                    files,
                    arrow === "forward" ? "right" : "left",
                  ),
                );
              }}
            >
              <FileIcon name={f.name} />
              {basename(f.name)}
              {ambiguous(f) && (
                <small>{dirname(f.name) || t("Workspace root")}</small>
              )}
            </button>
            <IconButton
              label={t("Close {name}", { name: f.name })}
              textLabel={t("Close")}
              onClick={() => c.closeTabs([f])}
            >
              <X />
            </IconButton>
          </div>
        ))}
      </Rearrange>
      <IconButton
        label={t("New…")}
        textLabel={t("New")}
        className="add-tab"
        onClick={(e) => menuAt("add", menus.File.slice(0, 4), e)}
      >
        <Plus />
      </IconButton>
      <span className="fill" />
      <button
        ref={save.badgeRef}
        className={
          "saved" + (save.healthy ? (save.low ? " low" : "") : " error")
        }
        aria-busy={save.dirty && save.healthy}
        title={
          save.isSaved && !save.low
            ? t("Changes are saved automatically in this browser")
            : save.status
        }
        onClick={() => c.showDialog({ type: "storage" })}
      >
        {save.healthy && !save.low ? <CloudCheck /> : <TriangleAlert />}
        <span>
          {textOnly && save.isSaved && !save.low ? t("Saved") : save.status}
        </span>
      </button>
      <IconButton
        label={t("Download file")}
        textLabel={t("Download")}
        title={t("Download file (Ctrl+Shift+S)")}
        disabled={!file}
        onClick={() => c.exportFile()}
      >
        <Download />
      </IconButton>
      <IconButton
        label={t("File actions")}
        textLabel={t("Actions")}
        onClick={(e) =>
          file
            ? fileMenu(e, [file])
            : menuAt("file-actions", menus.File, e, true)
        }
      >
        <MoreHorizontal />
      </IconButton>
    </div>
  );
}
