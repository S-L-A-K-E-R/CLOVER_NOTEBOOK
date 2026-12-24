import { languageNames, languageOf } from "../language";
import { LanguageSwitch } from "./LanguageSwitch";
import {
  Fragment,
  memo,
  useContext,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { chapters } from "../chapters";
import "./chapters.css";
import { marked } from "marked";
import DOMPurify from "dompurify";
import {
  Play,
  ArrowUp,
  ArrowDown,
  Trash2,
  Copy,
  Plus,
  ChevronDown,
  Code2,
  Text,
  Check,
  PenLine,
  Eraser,
  RotateCcw,
  Shuffle,
  ListOrdered,
  ChevronRight,
  Braces,
  LoaderCircle,
  MoreHorizontal,
} from "lucide-react";
import {
  cell,
  type Doc,
  type Kind,
  type Cell,
  type ExecutionMode,
} from "../model";
import type { Notify } from "../notice";
import { prefixEnd } from "../notebook";
import { Editor, type EditorProps } from "./Editor";
import { isReversed } from "./direction";
import { IconButton, Modal, TextOnly } from "./common";
import { Pictures, Sounds } from "./Media";
import { liquidGlass, popGlass } from "./liquidGlass/liquidGlass";
import { fade } from "./motion";
import { NotebookMinimap } from "./NotebookMinimap";
import { Plots } from "./Plot";
import { Rearrange } from "./Rearrange";
import { interfaceScale, rem } from "./scale";
import type { Runner } from "../runtime/useRunner";
import { rich } from "../i18n/rich";
import { currentLanguage, msg, plural, t } from "../i18n/translate";
import { useCurrentLanguage } from "../i18n/useLanguage";

function markdown(text: string) {
  const html = marked.parse(text, { async: false });
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "p",
      "pre",
      "code",
      "strong",
      "em",
      "ul",
      "ol",
      "li",
      "hr",
      "br",
      "blockquote",
      "del",
      "table",
      "thead",
      "tbody",
      "tr",
      "td",
      "th",
      "a",
    ],
    ALLOWED_ATTR: ["href", "title"],
    ALLOW_DATA_ATTR: false,
  });
}
function Prose({ source, edit }: { source: string; edit: () => void }) {
  // Every key press in a cell renders the notebook again.
  const html = useMemo(
    () => markdown(source || `_${t("Double-click to edit Markdown")}_`),
    [source, currentLanguage()],
  );
  return (
    <div
      className="prose"
      tabIndex={0}
      title={t("Double-click to edit Markdown")}
      onDoubleClick={edit}
      onKeyDown={(e) => {
        if (e.key === "Enter") edit();
      }}
      dir="auto"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
const names: Record<Kind, string> = {
  code: msg("Code"),
  markdown: msg("Markdown"),
  declarations: msg("Declarations"),
};
const modes = {
  free: {
    name: msg("Free||execution mode"),
    icon: Shuffle,
    summary: msg("Run any cell with the current variables."),
    detail: msg(
      "Run any cell using the variables left by your last successful run.",
    ),
  },
  "top-to-bottom": {
    name: msg("Top to bottom"),
    icon: ListOrdered,
    summary: msg("Run from the first cell to the one you select."),
    detail: msg(
      "Start fresh and run every code cell through the selected cell. Earlier input prompts appear again.",
    ),
  },
};

const modeKeys = ["free", "top-to-bottom"] as const;

type ModeProps = {
  file: Doc;
  close: () => void;
  change: (mode: ExecutionMode) => void;
};

function ModeOptions({
  file,
  change,
  close,
  compact,
}: ModeProps & { compact?: boolean }) {
  const current = file.executionMode ?? "free";
  return (
    <div className="mode-options">
      {modeKeys.map((key) => {
        const { name, icon: Icon, detail, summary } = modes[key];
        const description = t(compact ? summary : detail);
        return (
          <button
            key={key}
            aria-label={t(name)}
            aria-description={description}
            aria-pressed={key === current}
            onClick={() => {
              if (key !== current) change(key);
              close();
            }}
          >
            <Icon />
            <span>
              <strong>{t(name)}</strong>
              <small>{description}</small>
            </span>
            {key === current && <Check />}
          </button>
        );
      })}
    </div>
  );
}

export function ExecutionModeDialog({ file, close, change }: ModeProps) {
  return (
    <Modal title={t("Notebook execution mode")} close={close}>
      <ModeOptions file={file} close={close} change={change} />
      <p className="mode-note">
        {rich(
          "Saved with <strong>{name}</strong>. Changing modes resets variables and keeps previous outputs. Run All always starts from the top.",
          { name: file.name },
        )}
      </p>
    </Modal>
  );
}

function ModePicker({
  file,
  runner,
  chooseMode,
}: Pick<Props, "file" | "runner" | "chooseMode">) {
  const mode = modes[file.executionMode ?? "free"];
  const list = useRef<HTMLDivElement>(null);
  const stopGlass = useRef<() => void>(undefined);
  const close = () => list.current?.hidePopover();
  useEffect(() => {
    if (runner.busy) close();
  }, [runner.busy]);
  return (
    <>
      <button
        className="execution-mode"
        aria-label={t("Notebook execution mode · {name}", {
          name: t(mode.name),
        })}
        popoverTarget="mode-picker"
        title={t("Execution mode · {name}. {detail}", {
          name: t(mode.name),
          detail: t(mode.detail),
        })}
        onClick={(event) => {
          const { bottom, left, right } =
            event.currentTarget.getBoundingClientRect();
          const end = isReversed() ? left : innerWidth - right;
          const style = list.current!.style;
          style.top = `${bottom + 5}px`;
          style.maxHeight = `calc(100dvh - ${bottom + 12}px)`;
          style.insetInlineEnd = `clamp(6px, ${end}px, 100vw - ${rem(310)})`;
        }}
        disabled={runner.busy}
      >
        <mode.icon />
        <span>{t("Mode")}</span>
        {t(mode.name)}
        <ChevronDown />
      </button>
      <div
        ref={list}
        id="mode-picker"
        popover="auto"
        role="group"
        aria-label={t("Execution modes")}
        className="popover mode-picker"
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          const buttons = Array.from(
            event.currentTarget.querySelectorAll("button"),
          );
          const index = buttons.indexOf(event.target as HTMLButtonElement);
          const step = event.key === "ArrowDown" ? 1 : -1;
          buttons[(index + step + buttons.length) % buttons.length].focus();
        }}
        onToggle={(event) => {
          stopGlass.current?.();
          stopGlass.current = undefined;
          if (event.newState !== "open") return;
          stopGlass.current = liquidGlass(event.currentTarget);
          event.currentTarget
            .querySelector<HTMLButtonElement>('[aria-pressed="true"]')
            ?.focus();
        }}
      >
        <ModeOptions
          file={file}
          change={(key) => runner.restart(file, key)}
          close={close}
          compact
        />
        {runner.history?.length ? (
          <p className="mode-warning">
            {t("Switching modes resets variables.")}
          </p>
        ) : null}
        <hr />
        <button
          onClick={() => {
            close();
            chooseMode();
          }}
        >
          {t("More about execution modes…")}
        </button>
      </div>
    </>
  );
}

type CellActions = {
  add: (kind: Kind, at: number) => void;
  duplicate: (index: number) => void;
  fold: (id: string) => void;
  edit: (id: string, on: boolean) => void;
  move: (from: number, to: number) => void;
  remove: (index: number) => void;
  openMenu: (id: string, pointer: number) => void;
};

// Every key press renders the notebook. This part has most of its elements, so
// it renders again only when what it shows changes. Its actions stay the same
// and always work on the present cells.
const CellTools = memo(function CellTools({
  id,
  index,
  last,
  rendered,
  foldable,
  actions,
}: {
  id: string;
  index: number;
  last: boolean;
  // Undefined for a cell with code.
  rendered?: boolean;
  foldable: boolean;
  actions: CellActions;
}) {
  useCurrentLanguage();
  return (
    <div className="cell-tools">
      {foldable && (
        <IconButton
          label={t("Fold code cell")}
          textLabel={t("Fold")}
          onClick={() => actions.fold(id)}
        >
          <ChevronDown />
        </IconButton>
      )}
      {rendered !== undefined && (
        <IconButton
          label={rendered ? t("Edit Markdown") : t("Render Markdown")}
          textLabel={rendered ? t("Edit") : t("Render")}
          onClick={() => actions.edit(id, rendered)}
        >
          {rendered ? <PenLine /> : <Check />}
        </IconButton>
      )}
      <IconButton
        label={t("Move cell up")}
        textLabel={t("Up")}
        disabled={!index}
        onClick={() => actions.move(index, index - 1)}
      >
        <ArrowUp />
      </IconButton>
      <IconButton
        label={t("Move cell down")}
        textLabel={t("Down")}
        disabled={last}
        onClick={() => actions.move(index, index + 1)}
      >
        <ArrowDown />
      </IconButton>
      <IconButton
        label={t("Duplicate cell")}
        textLabel={t("Duplicate")}
        onClick={() => actions.duplicate(index)}
      >
        <Copy />
      </IconButton>
      <IconButton
        label={t("Delete cell")}
        textLabel={t("Delete")}
        onClick={() => actions.remove(index)}
      >
        <Trash2 />
      </IconButton>
      <IconButton
        label={t("Cell options")}
        textLabel={t("More")}
        onClick={(e) => actions.openMenu(id, e.clientY)}
      >
        <MoreHorizontal />
      </IconButton>
    </div>
  );
});

const AddCells = memo(function AddCells({
  at,
  add,
  between = false,
}: {
  at: number;
  add: (kind: Kind, at: number) => void;
  between?: boolean;
}) {
  useCurrentLanguage();
  return (
    <div
      className={between ? "add-between" : "add-end"}
      data-item={between ? undefined : "add-end"}
      role="group"
      aria-label={
        between ? t("Insert after cell {at}", { at }) : t("Append cell")
      }
    >
      <button onClick={() => add("code", at)}>
        <Plus /> {t("Code")}
      </button>
      <button onClick={() => add("markdown", at)}>
        <Plus /> {t("Markdown")}
      </button>
    </div>
  );
});

type Props = {
  file: Doc;
  active: string;
  chooseMode: () => void;
  select: (id: string) => void;
  change: (cells: Cell[]) => void;
  editor: (i: number) => EditorProps;
  runner: Runner;
  addRef: React.MutableRefObject<(kind: Kind) => void>;
  revealRef: React.MutableRefObject<(id: string) => void>;
  focusCell: (id: string) => void;
  notify: Notify;
  minimap: boolean;
};
export function Notebook({
  file,
  active,
  chooseMode,
  select,
  change,
  editor,
  runner: r,
  addRef,
  revealRef,
  focusCell,
  notify,
  minimap,
}: Props) {
  const cells = file.cells!;
  const textOnly = useContext(TextOnly);
  const ordered = file.executionMode === "top-to-bottom";
  const language = languageOf(file);
  const end = ordered ? prefixEnd(cells, r.history ?? []) : cells.length;
  const [above, flip] = useState(false);
  const [editing, edit] = useState(""),
    [menu, setMenu] = useState(""),
    [hidden, hide] = useState<string[]>([]);
  const [removed, remember] = useState<{ index: number; cell: Cell }>();
  const [closed, fold] = useState(new Set<string>());
  const [inputs, foldInputs] = useState(new Set<string>());
  const { ends, parents } = chapters(cells, closed);
  function toggle(id: string, input = false) {
    const next = new Set(input ? inputs : closed);
    if (!next.delete(id)) next.add(id);
    (input ? foldInputs : fold)(next);
    select(id);
    setMenu("");
  }
  // Navigation from Search, Problems or Shift+Enter should expose the target
  // without opening unrelated chapters or discarding nested fold choices.
  function reveal(id: string) {
    const ancestors = parents.get(id);
    if (!ancestors && !inputs.has(id)) return;
    if (ancestors)
      fold(new Set([...closed].filter((k) => !ancestors.includes(k))));
    if (inputs.has(id))
      foldInputs(new Set([...inputs].filter((k) => k !== id)));
    focusCell(id);
  }
  revealRef.current = reveal;
  useLayoutEffect(() => {
    if (parents.has(active)) reveal(active);
  }, [active, cells, closed]);
  const index = cells.findIndex((c) => c.id === active);
  const count = cells.filter((c) => c.kind !== "markdown").length;
  function add(
    kind: Kind,
    at = index < 0 ? cells.length : index + 1,
    source = "",
  ) {
    if (cells.length >= 200)
      return notify(t("Notebook limit reached (200 cells)."), "hint");
    const c = cell(kind, source);
    change(cells.toSpliced(at, 0, c));
    select(c.id);
    setMenu("");
    if (kind === "markdown") edit(c.id);
    focusCell(c.id);
  }
  addRef.current = add;
  function move(i: number, to: number) {
    const next = cells.slice();
    next.splice(to, 0, ...next.splice(i, 1));
    change(next);
    select(cells[i].id);
    setMenu("");
  }
  function remove(i: number) {
    remember({ index: i, cell: cells[i] });
    const next = cells.toSpliced(i, 1);
    change(next);
    select(next[Math.min(i, next.length - 1)]?.id ?? "");
    setMenu("");
  }
  function convert(i: number, kind: Kind) {
    const c = cells[i];
    if (closed.has(c.id)) toggle(c.id);
    if (inputs.has(c.id)) toggle(c.id, true);
    change(cells.with(i, { ...c, kind, output: undefined }));
    setMenu("");
    if (kind === "markdown") edit(c.id);
    focusCell(c.id);
  }
  const present: CellActions = {
    add,
    duplicate: (i) => add(cells[i].kind, i + 1, cells[i].source),
    fold: (id) => toggle(id, true),
    edit(id, on) {
      edit(on ? id : "");
      if (on) focusCell(id);
    },
    move,
    remove,
    openMenu(id, pointer) {
      const scale = interfaceScale();
      flip(pointer > innerHeight - 335 * scale && pointer > 390 * scale);
      setMenu(id);
    },
  };
  const latest = useRef(present);
  latest.current = present;
  const [actions] = useState<CellActions>(() => ({
    add: (kind, at) => latest.current.add(kind, at),
    duplicate: (i) => latest.current.duplicate(i),
    fold: (id) => latest.current.fold(id),
    edit: (id, on) => latest.current.edit(id, on),
    move: (from, to) => latest.current.move(from, to),
    remove: (i) => latest.current.remove(i),
    openMenu: (id, pointer) => latest.current.openMenu(id, pointer),
  }));
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu("");
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [menu]);
  const executions = new Map(
    r.history?.map((step, i) => [step.id, { step, number: i + 1 }] as const),
  );
  // Changes whenever cells move or fold, but not while typing or printing.
  const arrangement = cells
    .map(({ id, kind, output }) =>
      [
        id,
        kind,
        editing === id,
        parents.has(id),
        inputs.has(id),
        hidden.includes(id),
        !!output,
      ].join(),
    )
    .join(";");
  return (
    <div className="notebook">
      <div className="nb-bar">
        <button
          className="add-cell"
          onClick={() => add("code")}
          title={t("Add a {language} code cell", {
            language: languageNames[language],
          })}
        >
          <Plus />
          {t("Code")}
        </button>
        <button
          className="add-cell"
          onClick={() => add("markdown")}
          title={t("Add a Markdown cell")}
        >
          <Plus />
          {t("Markdown")}
        </button>
        <button
          className="minor"
          title={t("Add file-scope functions, types and globals")}
          onClick={() => add("declarations")}
        >
          <Braces />
          {t("Declarations")}
        </button>
        <i className="separator" />
        {!ordered && (
          <button
            className="restart-session"
            aria-label={t("Restart session")}
            title={t(
              "Forget variables and execution history. Keep previous outputs.",
            )}
            disabled={r.busy || !r.history}
            onClick={() => r.restart(file)}
          >
            <RotateCcw />
            <span>{textOnly ? t("Restart") : t("Restart session")}</span>
          </button>
        )}
        <button
          className="clear-output"
          aria-label={t("Clear outputs")}
          title={
            ordered
              ? t("Clear all cell outputs")
              : t("Clear all cell outputs. Keep session variables.")
          }
          disabled={r.busy}
          onClick={() =>
            change(cells.map((c) => ({ ...c, output: undefined })))
          }
        >
          <Eraser />
          <span>{textOnly ? t("Clear") : t("Clear outputs")}</span>
        </button>
        <span className="fill" />
        {removed && (
          <button
            onClick={() => {
              change(cells.toSpliced(removed.index, 0, removed.cell));
              remember(undefined);
            }}
          >
            {t("Undo delete")}
          </button>
        )}
        <span className="nb-meta">
          {plural(count, "{count} code cell", "{count} code cells")}
        </span>
        <LanguageSwitch
          value={language}
          disabled={r.busy}
          change={(next) => r.restart(file, undefined, next)}
        />
        <ModePicker file={file} runner={r} chooseMode={chooseMode} />
      </div>
      <div className="notebook-scroll">
        <Rearrange className="sheet" order={arrangement}>
          {cells.map((c, i) => {
            const md = c.kind === "markdown",
              rendered = md && editing !== c.id,
              selected = active === c.id;
            const running = r.busy && r.owner === file.id && r.focus === c.id;
            const out = c.output;
            const last = executions.get(c.id);
            const number =
              last &&
              i < end &&
              last.step.source === c.source &&
              last.step.kind === c.kind
                ? last.number
                : undefined;
            const properties = editor(i);
            const folded = hidden.includes(c.id);
            const sounds = out && r.cellSounds.get(c.id);
            const canShow =
              out &&
              (out.text ||
                out.series.length ||
                out.charts?.length ||
                out.pictures?.length ||
                sounds);
            const childCount = (ends.get(i) ?? i + 1) - i - 1;
            const collapsed = childCount > 0 && closed.has(c.id);
            const covered = parents.has(c.id);
            const inputFolded = !md && inputs.has(c.id);
            const section = (
              <section
                className={`cell ${covered ? "in-fold" : ""} ${inputFolded ? "input-fold" : ""} ${md ? "md" : ""} ${selected ? "active" : ""} ${running ? "running" : ""}`}
                data-cell={c.id}
                data-item={c.id}
                onPointerDown={() => select(c.id)}
              >
                <div className="cell-gutter">
                  {rendered && childCount > 0 && (
                    <IconButton
                      className="chapter-toggle"
                      label={
                        collapsed
                          ? t("Expand chapter at cell {number}", {
                              number: i + 1,
                            })
                          : t("Collapse chapter at cell {number}", {
                              number: i + 1,
                            })
                      }
                      textLabel={collapsed ? t("Open") : t("Fold")}
                      aria-expanded={!collapsed}
                      onClick={() => toggle(c.id)}
                    >
                      {collapsed ? <ChevronRight /> : <ChevronDown />}
                    </IconButton>
                  )}
                  {!md && (
                    <>
                      <IconButton
                        label={
                          ordered
                            ? t("Run through cell {number} (Ctrl+Enter)", {
                                number: i + 1,
                              })
                            : t("Run cell {number} (Ctrl+Enter)", {
                                number: i + 1,
                              })
                        }
                        textLabel={running ? t("Busy") : t("Run")}
                        title={
                          ordered
                            ? t(
                                "Run from the top through this cell (Ctrl+Enter)",
                              )
                            : t(
                                "Run this cell in the current session (Ctrl+Enter)",
                              )
                        }
                        className="play-cell"
                        disabled={r.busy}
                        onClick={() => r.run(file, i)}
                      >
                        {running ? (
                          <LoaderCircle className="spin" />
                        ) : (
                          <Play size={15} fill="currentColor" />
                        )}
                      </IconButton>
                      <span
                        className="execution"
                        title={
                          number
                            ? t("Last successful execution: {number}", {
                                number,
                              })
                            : t("Not run in this session")
                        }
                      >
                        [{running ? "*" : (number ?? " ")}]
                      </span>
                    </>
                  )}
                </div>
                <div className={"block " + (rendered ? "rendered" : "")}>
                  <CellTools
                    id={c.id}
                    index={i}
                    last={i === cells.length - 1}
                    rendered={md ? rendered : undefined}
                    foldable={!md && !inputFolded && c.source.includes("\n")}
                    actions={actions}
                  />
                  {menu === c.id && (
                    <>
                      <div className="curtain" onClick={() => setMenu("")} />
                      <div
                        className="popover cell-menu"
                        ref={popGlass}
                        style={
                          above
                            ? { top: "auto", bottom: "calc(100% - 8px)" }
                            : undefined
                        }
                      >
                        <small>{t("Cell type")}</small>
                        {(["code", "declarations", "markdown"] as Kind[]).map(
                          (k) => (
                            <button
                              key={k}
                              className={c.kind === k ? "mint" : ""}
                              onClick={() => convert(i, k)}
                            >
                              {k === "code" ? (
                                <Code2 />
                              ) : k === "declarations" ? (
                                <Braces />
                              ) : (
                                <Text />
                              )}
                              {t(names[k])}
                            </button>
                          ),
                        )}
                        <hr />
                        {!md && (
                          <button onClick={() => toggle(c.id, true)}>
                            {inputFolded
                              ? t("Expand code cell")
                              : t("Fold code cell")}
                          </button>
                        )}
                        <button onClick={() => add("code", i)}>
                          {t("Insert code above")}
                        </button>
                        <button onClick={() => add("code", i + 1)}>
                          {t("Insert code below")}
                        </button>
                        {md && (
                          <button
                            onClick={() => {
                              setMenu("");
                              edit(rendered ? c.id : "");
                              if (rendered) focusCell(c.id);
                            }}
                          >
                            {rendered
                              ? t("Edit Markdown")
                              : t("Render Markdown")}
                          </button>
                        )}
                        <button onClick={() => add(c.kind, i + 1, c.source)}>
                          {t("Duplicate")}
                        </button>
                        <button onClick={() => remove(i)}>{t("Delete")}</button>
                        <button
                          onClick={() => {
                            change(cells.with(i, { ...c, output: undefined }));
                            setMenu("");
                          }}
                        >
                          {t("Clear output")}
                        </button>
                      </div>
                    </>
                  )}
                  {rendered ? (
                    <Prose
                      source={c.source}
                      edit={() => {
                        edit(c.id);
                        focusCell(c.id);
                      }}
                    />
                  ) : (
                    <>
                      {c.kind === "declarations" && (
                        <span className="scope-label">
                          {t("Declarations · file scope")}
                        </span>
                      )}
                      {inputFolded && (
                        <button
                          className="input-summary"
                          onClick={() => toggle(c.id, true)}
                        >
                          <ChevronRight /> {t(names[c.kind])} ·{" "}
                          {plural(
                            c.source.split("\n").length,
                            "{count} line",
                            "{count} lines",
                          )}
                        </button>
                      )}
                      <Editor
                        {...properties}
                        mini
                        md={md}
                        onRun={(next) => {
                          if (md) {
                            edit("");
                            if (next) {
                              if (cells[i + 1]) focusCell(cells[i + 1].id);
                              else add("code", i + 1);
                            }
                          } else properties.onRun(next);
                        }}
                      />
                    </>
                  )}
                  {rendered && collapsed && (
                    <button
                      className="chapter-summary"
                      onClick={() => toggle(c.id)}
                    >
                      {plural(
                        childCount,
                        "{count} hidden cell",
                        "{count} hidden cells",
                      )}
                    </button>
                  )}
                  {canShow && (
                    <div
                      className={"output " + (out.stale ? "stale" : "")}
                      ref={fade}
                    >
                      <IconButton
                        className="collapse-output"
                        label={folded ? t("Show output") : t("Hide output")}
                        textLabel={folded ? t("Show") : t("Hide")}
                        onClick={() =>
                          hide(
                            folded
                              ? hidden.filter((id) => id !== c.id)
                              : [...hidden, c.id],
                          )
                        }
                      >
                        {folded ? <ChevronRight /> : <ChevronDown />}
                      </IconButton>
                      {!md && r.isSavedOutput(out) && (
                        <div className="saved-output">
                          <span>
                            {!r.history?.length
                              ? t("Saved output · session empty")
                              : t("Saved output · not run in this session")}
                          </span>
                          <button
                            className="link"
                            aria-label={t(
                              "Run from the top through cell {number}",
                              { number: i + 1 },
                            )}
                            title={t(
                              "Start fresh and run all code through this cell. Earlier input prompts will appear again.",
                            )}
                            disabled={r.busy}
                            onClick={() => r.runThrough(file, i)}
                          >
                            <Play />
                            {t("Run through this cell")}
                          </button>
                        </div>
                      )}
                      {out.stale && (
                        <span className="stale-label">
                          {t("Previous output · run to refresh")}
                        </span>
                      )}
                      {folded ? (
                        <button
                          className="unfold"
                          onClick={() =>
                            hide(hidden.filter((id) => id !== c.id))
                          }
                        >
                          {t("Output hidden")}
                        </button>
                      ) : (
                        <>
                          {out.text && (
                            <pre
                              className={out.error ? "error" : ""}
                              role="region"
                              aria-label={t("Cell {number} output", {
                                number: i + 1,
                              })}
                              tabIndex={0}
                            >
                              {out.text}
                            </pre>
                          )}
                          <Plots series={out.series} charts={out.charts} />
                          {!!out.pictures?.length && (
                            <Pictures pictures={out.pictures} />
                          )}
                          {sounds && <Sounds sounds={sounds} />}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
            return (
              <Fragment key={c.id}>
                {i > 0 && !covered && (
                  <AddCells at={i} add={actions.add} between />
                )}
                {section}
              </Fragment>
            );
          })}
          <AddCells at={cells.length} add={actions.add} />
        </Rearrange>
        {minimap && <NotebookMinimap />}
      </div>
    </div>
  );
}
