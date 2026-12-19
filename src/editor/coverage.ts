import { StateField, StateEffect } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import type { CoverageLine } from "../runtime/coverage";

export const displayCoverage = StateEffect.define<CoverageLine[]>();
export const coverageMarks = StateField.define({
  create: () => Decoration.none,
  update(prev, tr) {
    for (const e of tr.effects)
      if (e.is(displayCoverage))
        return Decoration.set(
          e.value
            .filter((l) => l.line >= 1 && l.line <= tr.newDoc.lines)
            .map((l) =>
              Decoration.line({
                class: "cm-coverage " + l.status,
                attributes: {
                  "data-hits": "×" + l.hits,
                  title: l.status + " · " + l.hits + " hits",
                },
              }).range(tr.newDoc.line(l.line).from),
            ),
          true,
        );
    return tr.docChanged ? Decoration.none : prev;
  },
  provide: (field) => EditorView.decorations.from(field),
});
