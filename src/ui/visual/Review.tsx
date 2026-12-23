import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Download, TriangleAlert } from "lucide-react";
import { IconButton } from "../common";
import { changedLines } from "../../visual/emit";
import type { problem } from "../../visual/document";

function Source({
  title,
  source,
  start,
  end,
}: {
  title: string;
  source: string;
  start: number;
  end: number;
}) {
  const ref = useRef<HTMLPreElement>(null);
  const lines = source.split("\n");
  const count = lines.length - Number(lines.at(-1) === "");
  useLayoutEffect(() => {
    const pre = ref.current!;
    const height = parseFloat(getComputedStyle(pre).lineHeight);
    pre.scrollTop = height * Math.max(0, start - 3);
  }, [start]);
  return (
    <section>
      <h3>
        {title}
        <small>
          {count === 0 ? "Empty" : count === 1 ? "1 line" : count + " lines"}
        </small>
      </h3>
      <pre ref={ref} aria-label={title} tabIndex={0}>
        {lines.slice(0, start).join("\n")}
        {start > 0 && start < lines.length ? "\n" : ""}
        {end > start && <mark>{lines.slice(start, end).join("\n")}</mark>}
        {end > start && end < lines.length ? "\n" : ""}
        {lines.slice(end).join("\n")}
      </pre>
    </section>
  );
}

export function Review({
  source,
  original,
  busy,
  issue,
  back,
  go,
  apply,
  saveCopy,
}: {
  source: string;
  original: string;
  busy: boolean;
  issue: ReturnType<typeof problem>;
  back: () => void;
  go: (id: string) => void;
  apply: (source: string) => void;
  saveCopy: (source: string) => void;
}) {
  const [error, tell] = useState("");
  const { start, oldEnd, newEnd } = changedLines(original, source);
  const changed = source !== original;
  const warning =
    error ||
    issue?.message ||
    (busy ? "Wait for the current run to finish." : "");
  return (
    <div className="visual-editor">
      <div className="visual-toolbar">
        <button autoFocus onClick={back}>
          <ArrowLeft />
          Back to blocks
        </button>
        <span className="fill" />
        <IconButton
          label="Download code"
          textLabel="Download"
          disabled={!!issue}
          onClick={() => saveCopy(source)}
        >
          <Download />
        </IconButton>
        <button
          className="primary"
          disabled={!changed || busy || !!issue}
          onClick={() => {
            try {
              apply(source);
            } catch (error) {
              tell((error as Error).message);
            }
          }}
        >
          <Check />
          Apply to code
        </button>
      </div>
      {warning && (
        <div className="map-warning" role="alert">
          <TriangleAlert />
          {warning}
          {issue?.node && (
            <button className="link" onClick={() => go(issue.node!.id)}>
              Show block
            </button>
          )}
        </div>
      )}
      <div className="visual-review">
        <Source
          title="Original source"
          source={original}
          start={start}
          end={oldEnd}
        />
        <Source
          title="Generated source"
          source={source}
          start={start}
          end={newEnd}
        />
      </div>
      <div className="map-summary">
        {changed
          ? "Review the highlighted changes. Apply updates the source and records the edit in History."
          : "No changes to the source."}
      </div>
    </div>
  );
}
