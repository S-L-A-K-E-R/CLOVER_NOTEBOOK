import { useMemo } from "react";
import { cpp } from "@codemirror/lang-cpp";
import { EditorState } from "@codemirror/state";
import { TriangleAlert } from "lucide-react";
import { colorSpans } from "../../editor/codeColors";
import type { Language } from "../../language";
import type { Strictness } from "../../strictness";
import { plural, t } from "../../i18n/translate";
import { findingsAt, samples } from "./sample";

/** The same small program at every level, with what Clang says about it. */
export function SampleCode({
  language,
  strictness,
}: {
  language: Language;
  strictness: Strictness;
}) {
  const sample = samples[language];
  const lines = useMemo(() => {
    const state = EditorState.create({ doc: sample.code, extensions: [cpp()] });
    return Array.from({ length: state.doc.lines }, (_, i) => {
      const { from, to, text } = state.doc.line(i + 1);
      const parts = [];
      let at = 0;
      for (const span of colorSpans(state, from, to)) {
        parts.push(text.slice(at, span.from));
        parts.push(
          <span key={span.from} style={{ color: `var(--${span.color})` }}>
            {text.slice(span.from, span.to)}
          </span>,
        );
        at = span.to;
      }
      return [...parts, text.slice(at)];
    });
  }, [sample]);
  const findings = findingsAt(sample, strictness);
  return (
    <figure className="setup-sample">
      <figcaption role="status">
        <TriangleAlert />
        {plural(
          findings.length,
          "{count} warning in this program",
          "{count} warnings in this program",
        )}
      </figcaption>
      <div tabIndex={0} role="group" aria-label={t("Example")}>
        {lines.map((parts, i) => {
          const finding = findings.find(({ line }) => line === i + 1);
          return (
            <div key={i} className={finding ? "found" : ""}>
              <code>{parts}</code>
              {finding && (
                <span title={finding.message}>{finding.message}</span>
              )}
            </div>
          );
        })}
      </div>
    </figure>
  );
}
