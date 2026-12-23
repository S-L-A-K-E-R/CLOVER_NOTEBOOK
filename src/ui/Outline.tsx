import { useDeferredValue, useMemo } from "react";
import {
  Braces,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Text,
  type LucideIcon,
} from "lucide-react";
import { outlineFunctions } from "../editor/outline";
import type { Doc } from "../model";
import { Fold } from "./Fold";
import type { Location } from "./Sidebar";
import { VisibleRows } from "./VisibleRows";

type Item = {
  key: string;
  label: string;
  Icon: LucideIcon;
  line: number;
  cell?: string;
};

function cellItems(cells: NonNullable<Doc["cells"]>): Item[] {
  let codeNumber = 0;
  return cells.map((c) => ({
    key: c.id,
    label:
      c.kind === "markdown"
        ? c.source.split("\n", 1)[0].replace(/^#+\s*/, "") || "Markdown"
        : (c.kind === "code" ? "Code" : "Declarations") + " " + ++codeNumber,
    Icon: c.kind === "markdown" ? Text : c.kind === "code" ? FileCode2 : Braces,
    cell: c.id,
    line: 1,
  }));
}

const functionItems = (source: string): Item[] =>
  outlineFunctions(source).map(({ name, line }, i) => ({
    key: String(i),
    label: name + "()",
    Icon: Braces,
    line,
  }));

// Shorter files are read at once, without a flicker.
const longSource = 100_000;

// The functions of a file or the cells of a notebook, below the files.
export function Outline({
  file,
  open,
  shown,
  show,
}: {
  file?: Doc;
  open: (where: Location) => void;
  shown: boolean;
  show: (shown: boolean) => void;
}) {
  // Reading a long file takes time, so typing and opening it go first. Another
  // file must not show the outline of the last one.
  const earlier = useDeferredValue(file);
  const reading =
    earlier?.id !== file?.id && (file?.source.length ?? 0) > longSource;
  const { cells, source = "" } =
    (earlier?.id === file?.id ? earlier : file) ?? {};
  const items = useMemo(
    () =>
      !shown || reading ? [] : cells ? cellItems(cells) : functionItems(source),
    [shown, reading, cells, source],
  );
  return (
    <>
      <button className="outline-title" onClick={() => show(!shown)}>
        {shown ? <ChevronDown /> : <ChevronRight />}Outline
      </button>
      <Fold open={shown} className="outline">
        {file && items.length ? (
          <VisibleRows rows={items} rowKey={({ key }) => key}>
            {({ key, label, Icon, line, cell }) => (
              <button
                data-item={key}
                onClick={() => open({ doc: file, line, cell })}
              >
                <Icon />
                {label}
              </button>
            )}
          </VisibleRows>
        ) : (
          <small>{reading ? "Reading…" : "No symbols"}</small>
        )}
      </Fold>
    </>
  );
}
