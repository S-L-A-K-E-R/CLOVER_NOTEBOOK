import type { ComponentType } from "react";
import { Download, File } from "lucide-react";
import { MAX_FILE, type Doc } from "../model";
import { basename } from "../paths";
import "./fileViews.css";

export type FileViewProps = { file: Doc; download: () => void };

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`;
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
        This file isn’t text, so there is nothing to edit here (
        {size(file.bytes?.length ?? 0)}). Clover keeps it unchanged, and your
        programs can read it.
      </p>
      <button className="primary" onClick={download}>
        <Download />
        Download
      </button>
    </section>
  );
}

// What to show instead of the text editor. The first match wins. To support a
// type of file, such as images, add its component above the fallback.
const views: {
  opens: (file: Doc) => boolean;
  View: ComponentType<FileViewProps>;
}[] = [{ opens: (file) => !!file.bytes, View: BinaryFile }];

export const viewFor = (file: Doc) =>
  views.find((view) => view.opens(file))?.View;
