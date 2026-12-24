import { useDeferredValue, useMemo } from "react";
import {
  Braces,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Text,
  type LucideIcon,
} from "lucide-react";
import {
  outlineFunctions,
  outlineHeadings,
  type OutlineHeading,
} from "../editor/outline";
import { languageOf } from "../language";
import type { Doc } from "../model";
import { isCSource, isMarkdown } from "../workspace";
import { Fold } from "./Fold";
import { rem } from "./scale";
import type { Location } from "./Sidebar";
import { VisibleRows } from "./VisibleRows";
import { t } from "../i18n/translate";

type Item = {
  key: string;
  label: string;
  Icon: LucideIcon;
  line: number;
  cell?: string;
  heading?: OutlineHeading;
  // How far a heading is below the highest one.
  depth?: number;
};

function cellItems(cells: NonNullable<Doc["cells"]>): Item[] {
  let codeNumber = 0;
  return cells.map((c) => ({
    key: c.id,
    label:
      c.kind === "markdown"
        ? c.source.split("\n", 1)[0].replace(/^#+\s*/, "") || t("Markdown")
        : c.kind === "code"
          ? t("Code {number}", { number: ++codeNumber })
          : t("Declarations {number}", { number: ++codeNumber }),
    Icon: c.kind === "markdown" ? Text : c.kind === "code" ? FileCode2 : Braces,
    cell: c.id,
    line: 1,
  }));
}

const functionItems = (source: string, cpp: boolean): Item[] =>
  outlineFunctions(source, cpp).map(({ name, line }, i) => ({
    key: String(i),
    label: name + "()",
    Icon: Braces,
    line,
  }));

function headingItems(source: string): Item[] {
  const headings = outlineHeadings(source);
  const topLevel = Math.min(...headings.map(({ level }) => level));
  return headings.map((heading, i) => ({
    key: String(i),
    label: heading.text,
    Icon: Text,
    line: heading.line,
    heading,
    depth: heading.level - topLevel,
  }));
}

// Shorter files are read at once, without a flicker.
const longSource = 100_000;

// The functions of a file, the headings of a Markdown file or the cells of a
// notebook, below the files.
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
  const markdown = !!file && isMarkdown(file);
  const code = !!file && isCSource(file);
  const cpp = code && languageOf(file) === "c++";
  const items = useMemo(() => {
    if (!shown || reading) return [];
    if (cells) return cellItems(cells);
    if (markdown) return headingItems(source);
    return code ? functionItems(source, cpp) : [];
  }, [shown, reading, cells, source, markdown, code, cpp]);
  return (
    <>
      <button className="outline-title" onClick={() => show(!shown)}>
        {shown ? <ChevronDown /> : <ChevronRight />}
        {t("Outline")}
      </button>
      <Fold open={shown} className="outline">
        {file && items.length ? (
          <VisibleRows
            rows={items}
            rowKey={({ key }) => key}
            rowText={({ label, depth = 0 }) => ({
              text: label,
              indent: depth * 12,
            })}
          >
            {({ key, label, Icon, line, cell, heading, depth }) => (
              <button
                data-item={key}
                style={
                  depth === undefined
                    ? undefined
                    : { paddingInlineStart: rem(10 + depth * 12) }
                }
                onClick={() => open({ doc: file, line, cell, heading })}
              >
                <Icon />
                <bdi>{label}</bdi>
              </button>
            )}
          </VisibleRows>
        ) : (
          <small>
            {reading
              ? t("Reading…")
              : markdown
                ? t("No headings")
                : t("No symbols")}
          </small>
        )}
      </Fold>
    </>
  );
}
