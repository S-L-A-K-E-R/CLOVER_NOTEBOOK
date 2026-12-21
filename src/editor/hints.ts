import { StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  showTooltip,
  type Tooltip,
} from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { callAt, signatures, type Call } from "./signatures";
import type { Settings, Workspace } from "../model";
import "./hints.css";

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

function tooltip(call: Call): Tooltip {
  return {
    pos: call.pos,
    above: true,
    create() {
      const dom = document.createElement("div");
      dom.className = "cm-signature";
      dom.setAttribute("role", "tooltip");
      if (call.result) dom.append(call.result + " ");
      const name = document.createElement("b");
      name.textContent = call.name;
      dom.append(name, "(");
      if (!call.parameters.length && call.result) dom.append("void");
      call.parameters.forEach(([display], i) => {
        if (i) dom.append(", ");
        const span = document.createElement(
          i === call.active ? "strong" : "span",
        );
        span.textContent = display;
        dom.append(span);
      });
      dom.append(")");
      return { dom };
    },
  };
}
const show = StateEffect.define<Call | null>();
const empty = { marks: Decoration.none, tip: null as Tooltip | null };
export const parameterHints = StateField.define<typeof empty>({
  create: () => empty,
  update(value, tr) {
    for (const effect of tr.effects)
      if (effect.is(show)) {
        const call = effect.value;
        if (!call) return empty;
        return {
          marks: Decoration.set(
            call.labels.map(({ label, at }) =>
              Decoration.widget({ widget: new Hint(label), side: -1 }).range(
                at,
              ),
            ),
          ),
          tip: tooltip(call),
        };
      }
    return tr.docChanged ? empty : value;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (v) => v.marks),
    showTooltip.from(field, (v) => v.tip),
  ],
});

// One listener set for the whole notebook. Automatic mode follows the caret.
// Holding Alt also reveals inline labels and lets the pointer take priority.
export function listenForHints(
  workspace: () => Workspace,
  mode: Settings["parameterHelp"],
) {
  if (mode === "Off") return;
  let pointer: { x: number; y: number } | undefined,
    held = false,
    manual = false,
    frame = 0;
  let active: EditorView | undefined,
    previous = "",
    lastFile: Workspace["files"][number] | undefined;
  let names: ReturnType<typeof signatures> | undefined;
  function paint(view?: EditorView, call?: Call) {
    const key = JSON.stringify(call);
    if (
      active === view &&
      previous === key &&
      view?.state.field(parameterHints).tip
    )
      return;
    if (active && active !== view && active.dom.isConnected)
      active.dispatch({ effects: show.of(null) });
    active = view;
    previous = key;
    view?.dispatch({ effects: show.of(call ?? null) });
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
    const tree = syntaxTree(v.state);
    if (lastFile !== file || !names) {
      const cell = v.dom.closest<HTMLElement>("[data-cell]")?.dataset.cell;
      const part = file.cells?.find((c) => c.id === cell) ?? file;
      names = signatures(file, w.files, { part, tree });
      lastFile = file;
    }
    const call = callAt(tree, (a, b) => v.state.sliceDoc(a, b), pos, names);
    if (!call) return false;
    if (!held) call.labels = [];
    paint(v, call);
    return true;
  }
  function refresh() {
    if (frame || (!held && !manual && mode !== "Automatic")) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (document.querySelector("dialog[open]")) return reset();
      if (
        held &&
        pointer &&
        inspect(document.elementFromPoint(pointer.x, pointer.y), true)
      )
        return;
      if (!inspect(document.activeElement, false)) {
        manual = false;
        paint();
      }
    });
  }
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    held = manual = false;
    paint();
  }
  function down(e: KeyboardEvent) {
    if (e.isComposing || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape" && active) {
      e.preventDefault();
      reset();
    } else if (e.key === "Alt" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      held = true;
      refresh();
    } else if (
      (e.ctrlKey || e.metaKey) &&
      e.shiftKey &&
      e.code === "Space" &&
      !e.altKey &&
      (e.target as HTMLElement)?.closest(".cm-editor")
    ) {
      e.preventDefault();
      manual = true;
      refresh();
    } else if (held && e.key !== "Alt") reset();
  }
  function up(e: KeyboardEvent) {
    if (e.key === "Alt") reset();
    if (e.key !== "Escape") refresh();
  }
  const events = new AbortController();
  const options = { signal: events.signal };
  window.addEventListener("keydown", down, options);
  window.addEventListener("keyup", up, options);
  window.addEventListener("blur", reset, options);
  window.addEventListener(
    "pointermove",
    (e) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (held) refresh();
    },
    options,
  );
  window.addEventListener("pointerdown", reset, options);
  document.addEventListener(
    "pointerleave",
    () => {
      pointer = undefined;
      refresh();
    },
    options,
  );
  document.addEventListener("visibilitychange", reset, options);
  document.addEventListener(
    "scroll",
    () => {
      if (held) refresh();
    },
    { ...options, capture: true },
  );
  for (const name of [
    "input",
    "focusin",
    "focusout",
    "selectionchange",
    "pointerup",
  ])
    document.addEventListener(name, refresh, options);
  refresh();
  return () => {
    events.abort();
    reset();
  };
}
