import {
  useState,
  type ComponentType,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Download, File } from "lucide-react";
import { MAX_FILE, type Doc } from "../model";
import { basename } from "../paths";
import { IconButton } from "./common";
import type { Location } from "./Sidebar";
import "./fileViews.css";
import { msg, plural, t } from "../i18n/translate";

export type FileViewProps = {
  file: Doc;
  // Every file of the workspace, for links from one file to another.
  files: Doc[];
  open: (location: Location) => void;
  download: () => void;
  // Switches to the text editor, at a line when one is given.
  showText: (line?: number, col?: number) => void;
  // A place in this file to show, new each time someone asks for one.
  target?: Location;
  // Where a view puts its own buttons, with createPortal. Null until the bar
  // is on the page.
  tools: HTMLElement | null;
};
export type FileViewType = {
  // Names the view in the switch above the file, such as "Table".
  label: string;
  opens: (file: Doc) => boolean;
  View: ComponentType<FileViewProps>;
  // Offer this view after the others instead of opening files with it.
  last?: boolean;
};

// Each module in views/ exports one FileViewType as its default. Finding them
// by folder lets a new type of file be added without editing a shared list.
const views = Object.values(
  import.meta.glob<FileViewType>("./views/*.tsx", {
    eager: true,
    import: "default",
  }),
).sort((a, b) => Number(!!a.last) - Number(!!b.last));

const textLabel = msg("Text");

// Which view each file is shown with. A file opens with its first view, or as
// text when it has none, and keeps the choice made for it until a reload.
export function useFileViews(file?: Doc) {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [target, setTarget] = useState<Location>();
  const matching =
    file && !file.cells ? views.filter((view) => view.opens(file)) : [];
  const labels = matching.map((view) => view.label);
  if (matching.length && !file?.bytes) labels.push(textLabel);
  const choose = (doc: Doc, label: string) =>
    setChosen((old) => ({ ...old, [doc.id]: label }));
  // There is nothing to view in an empty file. Remember that, so that the
  // editor stays while the first characters are typed.
  const blank = !!file && !file.bytes && !file.source.trim();
  if (file && matching.length && blank && !chosen[file.id])
    choose(file, textLabel);
  const wanted = file && chosen[file.id];
  const label = labels.find((name) => name === wanted) ?? labels[0];
  return {
    labels,
    label,
    // Undefined means the text editor.
    View:
      matching.find((view) => view.label === label)?.View ??
      (file?.bytes ? BinaryFile : undefined),
    choose,
    showText: (doc: Doc) => choose(doc, textLabel),
    target: target?.doc.id === file?.id ? target : undefined,
    // A page shows its own headings. Any other line needs the text.
    goTo: (location: Location) => {
      const page = location.doc.id === file?.id && label !== textLabel;
      if (location.heading && page) setTarget(location);
      else if (location.line) choose(location.doc, textLabel);
    },
  };
}
export type FileViews = ReturnType<typeof useFileViews>;

// One file in the way chosen for it, below a bar to choose another way.
export function FileContents({
  views: { labels, label, View, choose, target },
  editor,
  exportMenu,
  ...props
}: Omit<FileViewProps, "tools" | "target"> & {
  views: FileViews;
  editor: () => ReactNode;
  // Opens the ways to export this file, if it has any besides downloading it.
  exportMenu?: (event: MouseEvent) => void;
}) {
  const [tools, setTools] = useState<HTMLElement | null>(null);
  return (
    <div className="file-contents">
      {labels.length > 0 && (
        <div className="file-bar">
          {labels.length > 1 && (
            <div role="group" aria-label={t("View as")} className="view-switch">
              {labels.map((name) => (
                <button
                  key={name}
                  aria-pressed={name === label}
                  onClick={() => choose(props.file, name)}
                >
                  {t(name)}
                </button>
              ))}
            </div>
          )}
          <div className="view-tools" ref={setTools} />
          {exportMenu && (
            <IconButton
              label={t("Print or export")}
              textLabel={t("Export")}
              aria-haspopup="menu"
              onClick={exportMenu}
            >
              <Download />
            </IconButton>
          )}
        </div>
      )}
      {View ? <View {...props} target={target} tools={tools} /> : editor()}
    </div>
  );
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return plural(bytes, "{count} byte", "{count} bytes");
  return bytes < MAX_FILE / 4
    ? `${(bytes / 1024).toFixed(1)} KiB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

function BinaryFile({ file, download }: FileViewProps) {
  return (
    <section className="file-view" aria-label={file.name}>
      <File />
      <h2>{basename(file.name)}</h2>
      <p>
        {t(
          "This file isn’t text, so there is nothing to edit here ({size}). Clover keeps it unchanged, and your programs can read it.",
          { size: fileSize(file.bytes?.length ?? 0) },
        )}
      </p>
      <button className="primary" onClick={download}>
        <Download />
        {t("Download")}
      </button>
    </section>
  );
}
