import { StateField } from "@codemirror/state";
import { setDiagnosticsEffect, type Diagnostic } from "@codemirror/lint";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";

class Message extends WidgetType {
  readonly label: string;
  readonly details: string;
  readonly severity: string;
  constructor(items: Diagnostic[]) {
    super();
    const first = items.find((d) => d.severity === "error") ?? items[0];
    this.severity = first.severity;
    this.label =
      first.message.split("\n", 1)[0] +
      (items.length > 1 ? "  +" + (items.length - 1) : "");
    this.details = items.map((d) => d.severity + " · " + d.message).join("\n");
  }
  eq(other: Message) {
    return this.details === other.details;
  }
  toDOM() {
    const node = document.createElement("span");
    node.className = "cm-inline-message " + this.severity;
    node.title = this.details;
    node.setAttribute("aria-label", this.details);
    // Keep the editable DOM text identical to the user's source.
    node.dataset.message = this.label;
    return node;
  }
}

// Only decorate the document that produced these diagnostics. Mapping old
// widgets through edits can attach a compiler message to unrelated code.
export const inlineMessages = StateField.define({
  create: () => Decoration.none,
  update(previous, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setDiagnosticsEffect)) continue;
      const lines = new Map<number, Diagnostic[]>();
      for (const d of effect.value) {
        if (d.severity !== "error" && d.severity !== "warning") continue;
        const end = tr.newDoc.lineAt(d.from).to;
        const items = lines.get(end) ?? [];
        if (
          !items.some(
            (item) =>
              item.message === d.message && item.severity === d.severity,
          )
        )
          items.push(d);
        lines.set(end, items);
      }
      return Decoration.set(
        [...lines].map(([end, items]) =>
          Decoration.widget({ widget: new Message(items), side: 1 }).range(end),
        ),
        true,
      );
    }
    return tr.docChanged ? Decoration.none : previous;
  },
  provide: (field) => EditorView.decorations.from(field),
});
