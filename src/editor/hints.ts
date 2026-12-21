import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { labelsAt, signatures } from "./signatures";
import type { Workspace } from "../model";

class Hint extends WidgetType {
  constructor(readonly label: string) {
    super();
  }
  eq(other: Hint) {
    return other.label === this.label;
  }
  toDOM() {
    const node = document.createElement("span");
    node.className = "cm-parameter-hint";
    node.textContent = this.label + ":";
    return node;
  }
}
const show = StateEffect.define<ReturnType<typeof labelsAt>>();
export const parameterHints = StateField.define({
  create: () => Decoration.none,
  update(value, tr) {
    for (const e of tr.effects)
      if (e.is(show))
        return Decoration.set(
          e.value.map(({ label, at }) =>
            Decoration.widget({ widget: new Hint(label), side: -1 }).range(at),
          ),
        );
    return tr.docChanged ? Decoration.none : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

// One listener set for the whole notebook. Parse signatures lazily, once per
// hold. Hover takes priority over a caret in a different call.
export function listenForHints(workspace: () => Workspace) {
  let pointer: { x: number; y: number } | undefined,
    held = false,
    frame = 0;
  let active: EditorView | undefined,
    previous = "",
    names: ReturnType<typeof signatures> | undefined;
  function paint(view?: EditorView, labels: ReturnType<typeof labelsAt> = []) {
    const key = JSON.stringify(labels);
    if (active === view && previous === key) return;
    if (active && active !== view && active.dom.isConnected)
      active.dispatch({ effects: show.of([]) });
    active = view;
    previous = key;
    view?.dispatch({ effects: show.of(labels) });
  }
  function inspect(element: Element | null, hover: boolean) {
    const v = element instanceof HTMLElement && EditorView.findFromDOM(element);
    if (
      !v ||
      !v.contentDOM.contains(element) ||
      !v.state.field(parameterHints, false)
    )
      return false;
    const pos =
      hover && pointer ? v.posAtCoords(pointer) : v.state.selection.main.head;
    if (pos == null) return false;
    const w = workspace(),
      file = w.files.find((f) => f.id === w.active);
    if (!file) return false;
    names ??= signatures(file, w.files);
    const labels = labelsAt(
      syntaxTree(v.state),
      (a, b) => v.state.sliceDoc(a, b),
      pos,
      names,
    );
    if (!labels.length) return false;
    paint(v, labels);
    return true;
  }
  function refresh() {
    if (!held || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (
        !held ||
        (pointer &&
          inspect(document.elementFromPoint(pointer.x, pointer.y), true))
      )
        return;
      if (!inspect(document.activeElement, false)) paint();
    });
  }
  function reset() {
    held = false;
    names = undefined;
    paint();
  }
  function down(e: KeyboardEvent) {
    if (
      e.key === "Alt" &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey &&
      !document.querySelector("dialog[open]")
    ) {
      held = true;
      refresh();
    } else if (held && e.key !== "Alt") reset();
  }
  function up(e: KeyboardEvent) {
    if (e.key === "Alt") reset();
  }
  function move(e: PointerEvent) {
    pointer = { x: e.clientX, y: e.clientY };
    refresh();
  }
  function leave() {
    pointer = undefined;
    refresh();
  }
  const events = new AbortController();
  const options = { signal: events.signal };
  window.addEventListener("keydown", down, options);
  window.addEventListener("keyup", up, options);
  window.addEventListener("blur", reset, options);
  window.addEventListener("pointermove", move, options);
  window.addEventListener("pointerdown", reset, options);
  document.addEventListener("pointerleave", leave, options);
  document.addEventListener("visibilitychange", reset, options);
  document.addEventListener("scroll", refresh, { ...options, capture: true });
  return () => {
    events.abort();
    cancelAnimationFrame(frame);
    reset();
  };
}
