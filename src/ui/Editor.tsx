import { coverageMarks, displayCoverage } from "../editor/coverage";
import type { CoverageLine } from "../runtime/coverage";
import { parameterHints } from "../editor/hints";
import { inlineMessages } from "../editor/inline";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  Compartment,
  Facet,
  type Range,
  EditorSelection,
  EditorState,
  Prec,
} from "@codemirror/state";
import {
  EditorView,
  Decoration,
  ViewPlugin,
  type ViewUpdate,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  highlightSpecialChars,
  rectangularSelection,
  crosshairCursor,
} from "@codemirror/view";
import {
  indentUnit,
  bracketMatching,
  indentOnInput,
  foldGutter,
  foldKeymap,
  syntaxHighlighting,
  HighlightStyle,
  syntaxTree,
} from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import {
  history,
  historyField,
  defaultKeymap,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import {
  autocompletion,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
  snippetCompletion,
  completeFromList,
  acceptCompletion,
  type CompletionContext,
  type Completion,
  closeCompletion,
  pickedCompletion,
} from "@codemirror/autocomplete";
import { setDiagnostics, type Diagnostic } from "@codemirror/lint";
import { cpp, cppLanguage } from "@codemirror/lang-cpp";
import { markdown } from "@codemirror/lang-markdown";
import { clangOptions, type Suggest } from "../editor/completion";
import type { Problem } from "../notebook";
import type { Doc, Settings } from "../model";
import { resolveTheme } from "../theme";
import { standardWords, edition } from "../editor/standardWords";

const colors = HighlightStyle.define([
  {
    tag: [t.keyword, t.controlKeyword, t.modifier, t.definitionKeyword],
    color: "var(--keyword)",
  },
  {
    tag: [t.typeName, t.standard(t.typeName), t.className],
    color: "var(--type)",
  },
  { tag: [t.comment], color: "var(--comment)", fontStyle: "italic" },
  {
    tag: [t.string, t.special(t.string), t.character, t.regexp],
    color: "var(--string)",
  },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName)],
    color: "var(--fn)",
  },
  {
    tag: [t.number, t.bool, t.null, t.constant(t.name), t.literal],
    color: "var(--number)",
  },
  { tag: [t.meta, t.processingInstruction, t.macroName], color: "var(--meta)" },
  { tag: [t.operator, t.punctuation, t.bracket], color: "var(--punct)" },
  { tag: [t.escape], color: "var(--number)" },
  { tag: [t.heading, t.strong], fontWeight: "bold", color: "var(--accent)" },
]);
// Inspect parsed C comments so markers in strings and ordinary comments
// stay untouched, even when a block starts above the visible viewport.
const docMark = Decoration.mark({ class: "cm-doc-comment" });
function docComments(view: EditorView) {
  const { state, viewport } = view;
  const marks: Range<Decoration>[] = [];
  syntaxTree(state).iterate({
    ...viewport,
    enter({ name, from, to }) {
      if (name !== "LineComment" && name !== "BlockComment") return;
      const prefix = state.sliceDoc(from, from + 3);
      if (prefix === "///" || prefix === "/**")
        marks.push(docMark.range(from, to));
    },
  });
  return Decoration.set(marks);
}
const highlightDocComments = ViewPlugin.fromClass(
  class {
    decorations;
    constructor(view: EditorView) {
      this.decorations = docComments(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      )
        this.decorations = docComments(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const snippets = [
  snippetCompletion("for (int ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}", {
    label: "for",
    detail: "loop",
    type: "snippet",
  }),
  snippetCompletion("int main(void) {\n\t${}\n\treturn 0;\n}", {
    label: "main",
    detail: "entry point",
    type: "snippet",
  }),
  snippetCompletion('printf("${}\\n");', {
    label: "printf",
    detail: "print line",
    type: "snippet",
  }),
];
const semanticSource = Facet.define<() => EditorProps>();
function withHeader(word: {
  label: string;
  type: string;
  include?: string;
}): Completion {
  const { include, label, type } = word;
  if (!include) return { label, type };
  return {
    label,
    type,
    detail: "+ " + include,
    apply(view, option, from, to) {
      const header = include + "\n";
      view.dispatch({
        changes: [
          { from: 0, insert: header },
          { from, to, insert: label },
        ],
        selection: { anchor: from + label.length + header.length },
        annotations: pickedCompletion.of(option),
        userEvent: "input.complete",
      });
    },
  };
}
// Replace only what differs, so the caret stays where the user is working when
// new text arrives from outside the editor.
function changedRange(old: string, text: string) {
  const shorter = Math.min(old.length, text.length);
  let from = 0,
    end = 0;
  while (from < shorter && old[from] === text[from]) from++;
  while (
    end < shorter - from &&
    old[old.length - 1 - end] === text[text.length - 1 - end]
  )
    end++;
  return {
    from,
    to: old.length - end,
    insert: text.slice(from, text.length - end),
  };
}
async function completions(context: CompletionContext) {
  const [getProps] = context.state.facet(semanticSource);
  const {
    complete,
    settings,
    identity,
    completionScope: { file, files },
  } = getProps();
  const member = context.matchBefore(/(?:\.|->)\s*[a-zA-Z_0-9]*$/);
  const node = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (
    [
      "LineComment",
      "BlockComment",
      "String",
      "Char",
      "SystemLibString",
      "Number",
    ].includes(node.name)
  )
    return null;
  const before = context.matchBefore(/\w*$/);
  if (!before || (!member && !context.explicit && before.text.length < 2))
    return null;
  const { from } = before;
  const source = context.state.doc.toString();
  const options: Completion[] = [];
  if (member || context.explicit) {
    const output = await complete(source, from);
    if (context.aborted || getProps().settings.standard !== settings.standard)
      return null;
    options.push(...clangOptions(output, !!member));
    if (member)
      return options.length ? { from, options, validFor: /^\w*$/ } : null;
  }
  const semantic = new Set(options.map((o) => o.label));
  const words = standardWords(settings.standard, file, files, identity, source);
  for (const word of words)
    if (!semantic.has(word.label)) options.push(withHeader(word));
  for (const snippet of snippets) {
    if (snippet.label === "for" && edition(settings.standard) < 1999) continue;
    if (
      snippet.label === "printf" &&
      words.some((w) => w.label === "printf" && w.include)
    )
      continue;
    options.push(snippet);
  }
  return completeFromList(options)(context);
}
function configure(s: Settings) {
  return [
    EditorState.tabSize.of(s.indent),
    indentUnit.of(" ".repeat(s.indent)),
    EditorView.theme({}, { dark: resolveTheme(s).scheme === "dark" }),
    s.inlineErrors ? inlineMessages : [],
    s.wrap ? EditorView.lineWrapping : [],
    autocompletion({
      activateOnTyping: s.autoComplete,
      activateOnTypingDelay: 170,
      // Once suggestions appear, an immediate Tab should accept, never indent.
      interactionDelay: 0,
      icons: true,
      defaultKeymap: false,
      tooltipClass: () => "clover-suggest",
    }),
  ];
}
export function jump(v: EditorView, line: number, col = 1, len = 0) {
  const row = v.state.doc.line(Math.min(v.state.doc.lines, Math.max(1, line)));
  const from = Math.min(row.to, row.from + Math.max(0, col - 1));
  v.dispatch({
    selection: EditorSelection.single(from, Math.min(row.to, from + len)),
    effects: EditorView.scrollIntoView(from, { y: "center" }),
  });
  v.focus();
}
// Retain undo, selection and scroll when switching tabs without keeping
// mounted editors for every workspace file. Never persist undo history.
const fields = { history: historyField };
const recent = new Map<
  string,
  { state: ReturnType<EditorState["toJSON"]>; top: number; left: number }
>();
export type EditorProps = {
  complete: Suggest;
  completionScope: { file: Doc; files: Doc[] };
  identity: string;
  text: string;
  name: string;
  mini?: boolean;
  coverage?: CoverageLine[];
  playbackLine?: number;
  md?: boolean;
  settings: Settings;
  problems: Problem[];
  onDefinition: (offset: number) => void;
  onReferences: (offset: number) => void;
  onCodeMenu: (view: EditorView, offset: number, x: number, y: number) => void;
  onChange: (s: string) => void;
  onRun: (advance: boolean) => void;
  onReady: (v: EditorView | null) => void;
  onFocus: (v: EditorView) => void;
  onPosition: (line: number, col: number) => void;
};
export function Editor(p: EditorProps) {
  const root = useRef<HTMLDivElement>(null),
    view = useRef<EditorView | null>(null),
    props = useRef(p);
  const playback = useRef(new Compartment());
  const conf = useRef(new Compartment());
  props.current = p;
  useLayoutEffect(() => {
    function keyboardMenu(view: EditorView) {
      const offset = view.state.selection.main.head;
      const coords =
        view.coordsAtPos(offset) ?? view.dom.getBoundingClientRect();
      props.current.onCodeMenu(view, offset, coords.left, coords.bottom);
      return true;
    }
    const extensions = [
      semanticSource.of(() => props.current),
      lineNumbers(),
      coverageMarks,
      highlightSpecialChars(),
      history(),
      drawSelection(),
      rectangularSelection(),
      crosshairCursor(),
      p.mini
        ? []
        : [foldGutter(), highlightActiveLineGutter(), highlightActiveLine()],
      p.md
        ? markdown()
        : /\.[ch]$/.test(p.name)
          ? [
              cpp(),
              parameterHints,
              EditorView.domEventHandlers({
                contextmenu(event, view) {
                  if (event.shiftKey) return false;
                  if (!event.clientX && !event.clientY)
                    return keyboardMenu(view);
                  const x = event.clientX,
                    y = event.clientY;
                  const offset = view.posAtCoords({ x, y }, false);
                  const selection = view.state.selection.main;
                  view.focus();
                  if (
                    selection.empty ||
                    offset < selection.from ||
                    offset > selection.to
                  )
                    view.dispatch({ selection: { anchor: offset } });
                  props.current.onCodeMenu(view, offset, x, y);
                  return true;
                },
                mousedown(event, view) {
                  if (event.button === 2 && !event.shiftKey) return true;
                  if (
                    event.button !== 0 ||
                    !(event.ctrlKey || event.metaKey) ||
                    event.altKey ||
                    event.shiftKey
                  )
                    return false;
                  const offset = view.posAtCoords({
                    x: event.clientX,
                    y: event.clientY,
                  });
                  if (offset === null || !view.state.wordAt(offset))
                    return false;
                  event.preventDefault();
                  props.current.onDefinition(offset);
                  return true;
                },
              }),
              Prec.highest(
                keymap.of([
                  { key: "Shift-F10", run: keyboardMenu },
                  { key: "ContextMenu", run: keyboardMenu },
                  {
                    key: "Shift-F12",
                    run: (view) => {
                      props.current.onReferences(
                        view.state.selection.main.head,
                      );
                      return true;
                    },
                  },
                  {
                    key: "F12",
                    run: (view) => {
                      props.current.onDefinition(
                        view.state.selection.main.head,
                      );
                      return true;
                    },
                  },
                ]),
              ),
              cppLanguage.data.of({ autocomplete: completions }),
              Prec.highest(highlightDocComments),
            ]
          : [],
      syntaxHighlighting(colors),
      bracketMatching(),
      indentOnInput(),
      closeBrackets(),
      highlightSelectionMatches(),
      EditorView.contentAttributes.of({
        "aria-label": p.name,
        spellcheck: "false",
        autocorrect: "off",
        autocapitalize: "off",
      }),
      conf.current.of(configure(p.settings)),
      playback.current.of([]),
      Prec.highest(
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              props.current.onRun(false);
              return true;
            },
          },
          {
            key: "Shift-Enter",
            run: () => {
              props.current.onRun(true);
              return true;
            },
          },
          { key: "Tab", run: acceptCompletion },
          ...completionKeymap,
          ...closeBracketsKeymap,
        ]),
      ),
      keymap.of([
        indentWithTab,
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
        ...foldKeymap,
      ]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) props.current.onChange(u.state.doc.toString());
        if (
          u.view.hasFocus &&
          (u.focusChanged || u.docChanged || u.selectionSet)
        ) {
          if (u.focusChanged) props.current.onFocus(u.view);
          const pos = u.state.selection.main.head,
            line = u.state.doc.lineAt(pos);
          props.current.onPosition(line.number, pos - line.from + 1);
        }
      }),
    ];
    const saved = recent.get(p.identity);
    const restore = saved?.state.doc === p.text;
    const state =
      restore && saved
        ? EditorState.fromJSON(saved.state, { extensions }, fields)
        : EditorState.create({ doc: p.text, extensions });
    const v = new EditorView({ parent: root.current!, state });
    if (restore && saved) {
      v.scrollDOM.scrollTop = saved.top;
      v.scrollDOM.scrollLeft = saved.left;
    }
    view.current = v;
    p.onReady(v);
    return () => {
      recent.delete(p.identity);
      if (v.state.doc.length <= 512000)
        recent.set(p.identity, {
          state: v.state.toJSON(fields),
          top: v.scrollDOM.scrollTop,
          left: v.scrollDOM.scrollLeft,
        });
      if (recent.size > 30) recent.delete(recent.keys().next().value!);
      p.onReady(null);
      v.destroy();
      view.current = null;
    };
  }, [p.identity, p.mini, p.md, p.name]);
  useEffect(() => {
    const v = view.current!;
    const old = v.state.doc.toString();
    if (old !== p.text) v.dispatch({ changes: changedRange(old, p.text) });
  }, [p.text]);
  useEffect(() => {
    closeCompletion(view.current!);
  }, [p.settings.standard]);
  useEffect(() => {
    view.current!.dispatch({
      effects: conf.current.reconfigure(configure(p.settings)),
    });
  }, [p.settings]);
  useEffect(() => {
    view.current!.dispatch({ effects: displayCoverage.of(p.coverage ?? []) });
  }, [p.coverage, p.identity, p.name]);
  useEffect(() => {
    const v = view.current!;
    const line = p.playbackLine;
    if (!line || line > v.state.doc.lines) return;
    const pos = v.state.doc.line(line).from;
    const mark = Decoration.line({ class: "cm-playback" }).range(pos);
    v.dispatch({
      effects: [
        playback.current.reconfigure(
          EditorView.decorations.of(Decoration.set([mark])),
        ),
        EditorView.scrollIntoView(pos, { y: "nearest" }),
      ],
    });
    return () => {
      if (view.current === v)
        v.dispatch({ effects: playback.current.reconfigure([]) });
    };
  }, [p.playbackLine, p.identity, p.name]);
  useEffect(() => {
    const v = view.current!;
    const marks: Diagnostic[] = p.problems
      .filter(
        (d) =>
          !p.md &&
          d.file === p.name &&
          d.line <= v.state.doc.lines &&
          d.line >= 1,
      )
      .map((d) => {
        const row = v.state.doc.line(d.line),
          from = Math.min(row.to, row.from + Math.max(0, d.col - 1));
        return {
          from,
          to: Math.min(
            row.to,
            from + ((v.state.wordAt(from)?.to ?? from) - from || 1),
          ),
          severity: d.severity === "note" ? "info" : d.severity,
          message: d.hint ? d.hint + "\n" + d.message : d.message,
        };
      });
    v.dispatch(setDiagnostics(v.state, marks));
  }, [p.problems, p.name, p.identity, p.md, p.settings.inlineErrors]);
  return <div ref={root} className={p.mini ? "editor mini" : "editor full"} />;
}
