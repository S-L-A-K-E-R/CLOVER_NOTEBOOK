import { BookOpen, FilePlus2, FolderOpen } from "lucide-react";
import type { Commands } from "./types";

export function EmptyWorkspace({ commands: c }: { commands: Commands }) {
  return (
    <div className="empty">
      <img src="./clover.svg" alt="" />
      <h2>CLOVER NOTEBOOK</h2>
      <button onClick={() => c.create()}>
        <FilePlus2 />
        New C file
      </button>
      <button onClick={() => c.create("New notebook")}>
        <BookOpen />
        New notebook
      </button>
      <button onClick={c.pickFiles}>
        <FolderOpen />
        Open files
      </button>
    </div>
  );
}
