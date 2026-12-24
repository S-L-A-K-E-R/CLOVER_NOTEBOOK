import { Facet, StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  showTooltip,
  type Tooltip,
} from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { libraryFunctions } from "./librarySignatures";
import { callAt, signatures, type Call } from "./signatures";
import type { Settings, Workspace } from "../model";
import type { Suggest } from "./completion";
import { argumentsAt, OverloadHelp } from "./overloads";
import { languageOf } from "../language";
import { plural } from "../i18n/translate";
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

function signature(
  { name, result, parameters }: Pick<Call, "name" | "result" | "parameters">,
  active: number,
  noParameters = "",
) {
  const row = document.createElement("div");
  if (result) row.append(result + " ");
  const bold = document.createElement("b");
  bold.textContent = name;
  row.append(bold, "(");
  if (!parameters.length) row.append(noParameters);
  parameters.forEach(([display], i) => {
    if (i) row.append(", ");
    const span = document.createElement(i === active ? "strong" : "span");
    span.textContent = display;
    row.append(span);
  });
  row.append(")");
  return row;
}
// A name such as std::sort can have dozens.
const shownOthers = 5;

function tooltip(call: Call): Tooltip {
  const { pos, active, others, result } = call;
  return {
    pos,
    above: true,
    create() {
      const dom = document.createElement("div");
      dom.className = "cm-signature";
      dom.setAttribute("role", "tooltip");
      dom.append(signature(call, active, result && !others ? "void" : ""));
      for (const other of others?.slice(0, shownOthers) ?? [])
        dom.append(signature(other, active));
      const more = (others?.length ?? 0) - shownOthers;
      if (more > 0) {
        const note = document.createElement("small");
        note.textContent = plural(
          more,
          "{count} more function with this name",
          "{count} more functions with this name",
        );
        dom.append(note);
      }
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

// How to ask Clang about the code in an editor.
export const askClang = Facet.define<Suggest>();

// One listener set for the whole notebook. Automatic mode follows the caret.
// Holding Ctrl also reveals inline labels and lets the pointer take priority.
// It waits a moment first, so that shortcuts such as Ctrl+C show nothing.
const holdDelay = 250;
const isHoldKey = (key: string) => key === "Control" || key === "Meta";

export function listenForHints(
  workspace: () => Workspace,
  mode: Settings["parameterHelp"],
  // Headers of the libraries that the user added.
  headers: () => Workspace["files"] = () => [],
) {
  if (mode === "Off") return;
  let pointer: { x: number; y: number } | undefined,
    held = false,
    holding = 0,
    manual = false,
    frame = 0;
  let active: EditorView | undefined,
    previous = "",
    lastFile: Workspace["files"][number] | undefined,
    lastHeaders: Workspace["files"] | undefined;
  let names: ReturnType<typeof signatures> | undefined;
  const overloads = new OverloadHelp();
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
  // Clang knows methods, constructors and which of several functions fit.
  function cppCall(
    v: EditorView,
    pos: number,
    hover: boolean,
    known: ReturnType<typeof signatures>,
    simple?: Call,
  ): Call | undefined {
    const [ask] = v.state.facet(askClang);
    const source = v.state.doc.toString();
    const at = argumentsAt(syntaxTree(v.state), source, pos, hover);
    if (!ask || !at) return;
    const { starts, active, callee, plain } = at;
    // For the labels of all arguments, the last one counts.
    const found = overloads.at(
      source,
      at,
      held || active < 0 ? starts.length - 1 : active,
      lastFile!.id,
      ask,
      refresh,
    );
    if (!found.length) return;
    // The headers of the C library don't name their parameters.
    const named = plain && found.length === 1 && known.get(callee);
    if (
      simple &&
      named &&
      found[0].parameters.length &&
      found[0].parameters.every(([, name]) => !name)
    )
      return simple;
    const [first, ...others] = found.map((overload) => ({
      ...overload,
      name: overload.name === "operator()" ? callee : overload.name,
    }));
    const { parameters } = first;
    const last = parameters.length - 1;
    const isPack = parameters[last]?.[0].includes("...");
    return {
      pos,
      ...first,
      active: isPack ? Math.min(active, last) : active,
      labels: starts.flatMap((start, i) => {
        const label = parameters[i]?.[1];
        const written = /^\s*(?=[^\s,)}])/.exec(source.slice(start));
        return label && written
          ? [{ at: start + written[0].length, label }]
          : [];
      }),
      others,
    };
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
    const added = headers();
    if (lastFile !== file || lastHeaders !== added || !names) {
      const cell = v.dom.closest<HTMLElement>("[data-cell]")?.dataset.cell;
      const part = file.cells?.find((c) => c.id === cell) ?? file;
      names = signatures(
        file,
        [...added, ...w.files],
        { part, tree },
        (header) =>
          libraryFunctions(header, () => {
            names = undefined;
            refresh();
          }),
      );
      lastFile = file;
      lastHeaders = added;
    }
    let call: Call | undefined = callAt(
      tree,
      (a, b) => v.state.sliceDoc(a, b),
      pos,
      names,
      hover,
    );
    const cpp = languageOf(file, w.files) === "c++";
    overloads.waiting = false;
    if (cpp) {
      const better = cppCall(v, pos, hover, names, call);
      if (better) call = better;
    }
    if (!call) {
      if (!cpp || !overloads.waiting) return false;
      // Something to show can still come.
      paint();
      return true;
    }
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
  function release() {
    clearTimeout(holding);
    holding = 0;
    held = false;
  }
  function reset() {
    release();
    cancelAnimationFrame(frame);
    frame = 0;
    manual = false;
    paint();
  }
  function down(e: KeyboardEvent) {
    if (e.isComposing || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape" && active) {
      e.preventDefault();
      reset();
    } else if (isHoldKey(e.key)) {
      if (e.repeat || e.altKey || e.shiftKey) return;
      clearTimeout(holding);
      holding = window.setTimeout(() => {
        held = true;
        refresh();
      }, holdDelay);
    } else if (
      (e.ctrlKey || e.metaKey) &&
      e.shiftKey &&
      e.code === "Space" &&
      !e.altKey &&
      (e.target as HTMLElement)?.closest(".cm-editor")
    ) {
      e.preventDefault();
      release();
      manual = true;
      refresh();
    } else if (held) reset();
    else release();
  }
  function up(e: KeyboardEvent) {
    if (isHoldKey(e.key)) {
      // What Ctrl+Shift+Space opened stays until the caret leaves the call.
      if (manual) release();
      else reset();
    }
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
  // Not on pointerdown: hiding the labels moves the code, and Ctrl+click still
  // has to find the word under the pointer.
  window.addEventListener("mousedown", reset, options);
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
