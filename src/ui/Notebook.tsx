import { useEffect, useState } from "react";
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
import { prefixEnd } from "../notebook";
import { Editor, type EditorProps } from "./Editor";
import { IconButton, Modal } from "./common";
import { Plot } from "./Plot";
import type { Runner } from "../runtime/useRunner";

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
const names: Record<Kind, string> = {
  code: "Code",
  markdown: "Markdown",
  declarations: "Declarations",
};
const modes = {
  free: {
    name: "Free",
    icon: Shuffle,
    detail:
      "Run any cell using the variables left by your last successful run.",
  },
  "top-to-bottom": {
    name: "Top to bottom",
    icon: ListOrdered,
    detail:
      "Start fresh and run every C cell through the selected cell. Earlier input prompts appear again.",
  },
};

export function ExecutionModeDialog({
  file,
  close,
  change,
}: {
  file: Doc;
  close: () => void;
  change: (mode: ExecutionMode) => void;
}) {
  const current = file.executionMode ?? "free";
  return (
    <Modal title="Notebook execution mode" close={close}>
      <div className="mode-options">
        {(["free", "top-to-bottom"] as const).map((key) => {
          const { name, icon: Icon, detail } = modes[key];
          return (
            <button
              key={key}
              aria-label={name}
              aria-pressed={key === current}
              onClick={() => {
                if (key !== current) change(key);
                close();
              }}
            >
              <Icon />
              <span>
                <strong>{name}</strong>
                <small>{detail}</small>
              </span>
              {key === current && <Check />}
            </button>
          );
        })}
      </div>
      <p className="mode-note">
        Saved with <strong>{file.name}</strong>. Changing modes resets variables
        and keeps previous outputs. Run All always starts from the top.
      </p>
    </Modal>
  );
}
type Props = {
  file: Doc;
  active: string;
  chooseMode: () => void;
  select: (id: string) => void;
  change: (cells: Cell[]) => void;
  editor: (i: number) => EditorProps;
  runner: Runner;
  addRef: React.MutableRefObject<(kind: Kind) => void>;
  focusCell: (id: string) => void;
  notify: (m: string) => void;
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
  focusCell,
  notify,
}: Props) {
  const cells = file.cells!;
  const ordered = file.executionMode === "top-to-bottom";
  const mode = modes[file.executionMode ?? "free"];
  const end = ordered ? prefixEnd(cells, r.history ?? []) : cells.length;
  const [above, flip] = useState(false);
  const [editing, edit] = useState(""),
    [menu, setMenu] = useState(""),
    [hidden, hide] = useState<string[]>([]);
  const [removed, remember] = useState<{ index: number; cell: Cell }>();
  const index = cells.findIndex((c) => c.id === active);
  const count = cells.filter((c) => c.kind !== "markdown").length;
  function add(
    kind: Kind,
    at = index < 0 ? cells.length : index + 1,
    source = "",
  ) {
    if (cells.length >= 200)
      return notify("Notebook limit reached (200 cells).");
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
    change(cells.with(i, { ...c, kind, output: undefined }));
    setMenu("");
    if (kind === "markdown") edit(c.id);
    focusCell(c.id);
  }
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
  return (
    <div className="notebook">
      <div className="nb-bar">
        <button
          className="add-cell"
          onClick={() => add("code")}
          title="Add a C code cell"
        >
          <Plus />
          Code
        </button>
        <button
          className="add-cell"
          onClick={() => add("markdown")}
          title="Add a Markdown cell"
        >
          <Plus />
          Markdown
        </button>
        <button
          className="minor"
          title="Add file-scope functions, types and globals"
          onClick={() => add("declarations")}
        >
          <Braces />
          Declarations
        </button>
        <i className="separator" />
        {!ordered && (
          <button
            className="restart-session"
            aria-label="Restart session"
            title="Forget variables and execution history. Keep previous outputs."
            disabled={r.busy || !r.history}
            onClick={() => r.restart(file)}
          >
            <RotateCcw />
            <span>Restart session</span>
          </button>
        )}
        <button
          className="clear-output"
          aria-label="Clear outputs"
          title={
            ordered
              ? "Clear all cell outputs"
              : "Clear all cell outputs. Keep session variables."
          }
          disabled={r.busy}
          onClick={() =>
            change(cells.map((c) => ({ ...c, output: undefined })))
          }
        >
          <Eraser />
          <span>Clear outputs</span>
        </button>
        <span className="fill" />
        {removed && (
          <button
            onClick={() => {
              change(cells.toSpliced(removed.index, 0, removed.cell));
              remember(undefined);
            }}
          >
            Undo delete
          </button>
        )}
        <span className="nb-meta">
          {count} code cell{count === 1 ? "" : "s"}
        </span>
        <button
          className="execution-mode"
          aria-label={`Notebook execution mode · ${mode.name}`}
          aria-haspopup="dialog"
          title={`Execution mode · ${mode.name}. ${mode.detail}`}
          onClick={chooseMode}
          disabled={r.busy}
        >
          <mode.icon />
          <span>Mode</span>
          {mode.name}
          <ChevronDown />
        </button>
      </div>
      <div className="notebook-scroll">
        <div className="sheet">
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
            const canShow = out && (out.text || out.series.length > 0);
            return (
              <section
                className={`cell ${md ? "md" : ""} ${selected ? "active" : ""} ${running ? "running" : ""}`}
                data-cell={c.id}
                key={c.id}
                onPointerDown={() => select(c.id)}
              >
                <div className="cell-gutter">
                  {!md && (
                    <>
                      <IconButton
                        label={`Run ${ordered ? "through " : ""}cell ${i + 1} (Ctrl+Enter)`}
                        title={
                          ordered
                            ? "Run from the top through this cell (Ctrl+Enter)"
                            : "Run this cell in the current session (Ctrl+Enter)"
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
                            ? `Last successful execution: ${number}`
                            : "Not run in this session"
                        }
                      >
                        [{running ? "*" : (number ?? " ")}]
                      </span>
                    </>
                  )}
                </div>
                <div className={"block " + (rendered ? "rendered" : "")}>
                  <div className="cell-tools">
                    {md && (
                      <IconButton
                        label={rendered ? "Edit Markdown" : "Render Markdown"}
                        onClick={() => {
                          edit(rendered ? c.id : "");
                          if (rendered) focusCell(c.id);
                        }}
                      >
                        {rendered ? <PenLine /> : <Check />}
                      </IconButton>
                    )}
                    <IconButton
                      label="Move cell up"
                      disabled={!i}
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowUp />
                    </IconButton>
                    <IconButton
                      label="Move cell down"
                      disabled={i === cells.length - 1}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowDown />
                    </IconButton>
                    <IconButton
                      label="Duplicate cell"
                      onClick={() => add(c.kind, i + 1, c.source)}
                    >
                      <Copy />
                    </IconButton>
                    <IconButton label="Delete cell" onClick={() => remove(i)}>
                      <Trash2 />
                    </IconButton>
                    <IconButton
                      label="Cell options"
                      onClick={(e) => {
                        flip(e.clientY > innerHeight - 335 && e.clientY > 390);
                        setMenu(c.id);
                      }}
                    >
                      <MoreHorizontal />
                    </IconButton>
                  </div>
                  {menu === c.id && (
                    <>
                      <div className="curtain" onClick={() => setMenu("")} />
                      <div
                        className="popover cell-menu"
                        style={
                          above
                            ? { top: "auto", bottom: "calc(100% - 8px)" }
                            : undefined
                        }
                      >
                        <small>Cell type</small>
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
                              {names[k]}
                            </button>
                          ),
                        )}
                        <hr />
                        <button onClick={() => add("code", i)}>
                          Insert code above
                        </button>
                        <button onClick={() => add("code", i + 1)}>
                          Insert code below
                        </button>
                        {md && (
                          <button
                            onClick={() => {
                              setMenu("");
                              edit(rendered ? c.id : "");
                              if (rendered) focusCell(c.id);
                            }}
                          >
                            {rendered ? "Edit Markdown" : "Render Markdown"}
                          </button>
                        )}
                        <button onClick={() => add(c.kind, i + 1, c.source)}>
                          Duplicate
                        </button>
                        <button onClick={() => remove(i)}>Delete</button>
                        <button
                          onClick={() => {
                            change(cells.with(i, { ...c, output: undefined }));
                            setMenu("");
                          }}
                        >
                          Clear output
                        </button>
                      </div>
                    </>
                  )}
                  {rendered ? (
                    <div
                      className="prose"
                      tabIndex={0}
                      title="Double-click to edit Markdown"
                      onDoubleClick={() => {
                        edit(c.id);
                        focusCell(c.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          edit(c.id);
                          focusCell(c.id);
                        }
                      }}
                      dangerouslySetInnerHTML={{
                        __html: markdown(
                          c.source || "_Double-click to edit Markdown_",
                        ),
                      }}
                    />
                  ) : (
                    <>
                      {c.kind === "declarations" && (
                        <span className="scope-label">
                          Declarations · file scope
                        </span>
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
                  {canShow && (
                    <div className={"output " + (out.stale ? "stale" : "")}>
                      <IconButton
                        className="collapse-output"
                        label={folded ? "Show output" : "Hide output"}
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
                      {out.stale && (
                        <span className="stale-label">
                          Previous output · run to refresh
                        </span>
                      )}
                      {folded ? (
                        <button
                          className="unfold"
                          onClick={() =>
                            hide(hidden.filter((id) => id !== c.id))
                          }
                        >
                          Output hidden
                        </button>
                      ) : (
                        <>
                          {out.text && (
                            <pre className={out.error ? "error" : ""}>
                              {out.text}
                            </pre>
                          )}
                          {out.series.length > 0 && (
                            <Plot series={out.series} />
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
          <div className="add-end">
            <button onClick={() => add("code", cells.length)}>
              <Plus />
              Code
            </button>
            <button onClick={() => add("markdown", cells.length)}>
              <Plus />
              Markdown
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
