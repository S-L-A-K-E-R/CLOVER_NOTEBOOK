import { Profiler } from "./Profiler";
import { LinkerHelp } from "./LinkerHelp";
import { Coverage } from "./Coverage";
import { isReversed } from "./direction";
import { Visualizer } from "./Visualizer";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  ChevronDown,
  Copy,
  Download,
  Maximize2,
  Minimize2,
  Trash2,
  X,
  Terminal as TerminalIcon,
  PanelBottom,
  PanelRight,
  PanelsTopLeft,
  ExternalLink,
  AppWindow,
  Pin,
  Undo2,
} from "lucide-react";
import type { Runner, Panel } from "../runtime/useRunner";
import type { Settings, Dock, Doc } from "../model";
import type { Notify } from "../notice";
import type { Problem } from "../notebook";
import { basename } from "../paths";
import { codeFonts } from "../codeFonts";
import { textFont } from "../runtime/graphics";
import { Pictures, Sounds } from "./Media";
import { Plots } from "./Plot";
import { previewPaste, type Paste } from "../runtime/paste";
import type { Action } from "../workbench/types";
import { longestLine } from "../terminalLife/room";
import { PastePreview } from "./PastePreview";
import { TerminalLife } from "./TerminalLife";
import { viewOf } from "./childWindow";
import { IconButton, download } from "./common";
import { pop, terminalMotion } from "./motion";
import { interfaceScale, rem } from "./scale";
import { terminalActions } from "./terminalMenu";
import { msg, t } from "../i18n/translate";

export const docks: Dock[] = [
  msg("Bottom"),
  msg("Right"),
  msg("Floating"),
  msg("Full screen"),
];
const severities: Record<Problem["severity"], string> = {
  error: msg("error"),
  warning: msg("warning"),
  note: msg("note"),
};
export const dockIcons = [PanelBottom, PanelRight, PanelsTopLeft, Maximize2];

function Graphics({ r }: { r: Runner }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = r.frame!;
  const keys = r.controls;
  function reset() {
    keys.current = { ...keys.current, buttons: 0, keys: [] };
  }
  useLayoutEffect(() => {
    const c = canvas.current!.getContext("2d")!;
    let clipped = false;
    const unclip = () => {
      if (clipped) c.restore();
      clipped = false;
    };
    for (const [op, x, y, a, b, color, label] of frame.draw) {
      c.strokeStyle = c.fillStyle =
        "#" + (color >>> 0).toString(16).padStart(8, "0");
      switch (op) {
        case 0:
          c.clearRect(0, 0, frame.width, frame.height);
          c.fillRect(0, 0, frame.width, frame.height);
          break;
        case 1:
          c.beginPath();
          c.arc(x, y, Math.max(0, a), 0, Math.PI * 2);
          c.fill();
          break;
        case 2:
          c.fillRect(x, y, a, b);
          break;
        case 3:
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(a, b);
          c.stroke();
          break;
        case 4:
          c.font = textFont(a);
          c.textBaseline = "top";
          c.fillText(label, x, y);
          break;
        case 5:
          unclip();
          c.save();
          clipped = true;
          c.beginPath();
          c.rect(x, y, a, b);
          c.clip();
          break;
        case 6:
          unclip();
          break;
      }
    }
    unclip();
  }, [frame]);
  useEffect(() => {
    canvas.current?.focus();
    return reset;
  }, []);
  const codes: Record<string, number> = {
    ArrowDown: 264,
    ArrowLeft: 263,
    ArrowRight: 262,
    ArrowUp: 265,
    Escape: 256,
    Enter: 257,
    Backspace: 259,
    Shift: 340,
    Control: 341,
    Alt: 342,
  };
  // Other named keys, such as CapsLock, have no code.
  const key = (value: string) =>
    codes[value] ??
    (value.length === 1 ? value.toUpperCase().charCodeAt(0) : 0);
  return (
    <div className="game">
      <canvas
        tabIndex={0}
        aria-label={frame.title || t("Graphics")}
        ref={canvas}
        width={frame.width}
        height={frame.height}
        onBlur={reset}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          keys.current.x = ((e.clientX - b.left) * frame.width) / b.width;
          keys.current.y = ((e.clientY - b.top) * frame.height) / b.height;
          keys.current.buttons = e.buttons;
        }}
        onPointerDown={(e) => {
          e.currentTarget.focus();
          keys.current.buttons = e.buttons;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          keys.current.buttons = e.buttons;
        }}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === "Tab") return;
          e.preventDefault();
          if (!keys.current.keys.includes(key(e.key)))
            keys.current.keys.push(key(e.key));
          if ([...e.key].length === 1 && !e.ctrlKey && !e.metaKey)
            keys.current.typed = (keys.current.typed ?? "") + e.key;
        }}
        onWheel={(e) => {
          // About 100 pixels or 3 lines make one step.
          const step = e.deltaMode ? 3 : 100;
          keys.current.wheel = (keys.current.wheel ?? 0) - e.deltaY / step;
        }}
        onKeyUp={(e) => {
          keys.current.keys = keys.current.keys.filter((k) => k !== key(e.key));
        }}
      />
      <IconButton
        label={t("Save frame")}
        onClick={() =>
          canvas.current?.toBlob((b) => {
            if (b) download("frame.png", b);
          })
        }
      >
        <Download />
      </IconButton>
    </div>
  );
}
type Props = {
  r: Runner;
  s: Settings;
  openSource: (file: Doc) => void;
  dock: (d: Dock) => void;
  // Moves the terminal to a window of its own, where the browser can.
  detach?: () => void;
  // Moves it to a window that stays above all others, where the browser can.
  pin?: () => void;
  onTop: boolean;
  // Set while it is in such a window: moves it back.
  reattach?: () => void;
  jumpToAnalysis: (cell: number, line: number) => void;
  // Those of the last build or, after an edit, those found while typing.
  problems: Problem[];
  onProblem: (p: Problem) => void;
  // Has the compiler find headers in this folder of the project.
  addHeaderFolder: (folder: string) => void;
  notify: Notify;
  // Opens a right-click menu, in the window that the terminal is in.
  openMenu: (e: React.MouseEvent, items: Action[]) => void;
  showPlants: (shown: boolean) => void;
};
const panelNames: Record<Panel, string> = {
  Terminal: msg("Terminal"),
  Problems: msg("Problems"),
  Plot: msg("Plot"),
  Pictures: msg("Pictures"),
  Sounds: msg("Sounds"),
  Graphics: msg("Graphics"),
  Files: msg("Files"),
  Visualizer: msg("Visualizer"),
  Coverage: msg("Coverage"),
  Profiler: msg("Profiler"),
};
function Console({
  r,
  s,
  notify,
  copyAll,
  openMenu,
  showPlants,
}: Pick<Props, "r" | "s" | "notify" | "openMenu" | "showPlants"> & {
  copyAll: () => void;
}) {
  const [line, edit] = useState("");
  const ref = useRef<HTMLInputElement>(null),
    scroll = useRef<HTMLDivElement>(null);
  const waiting = r.phase === "Waiting for input";
  const [preview, review] = useState<Paste>();
  const range = useRef<[number, number] | undefined>(undefined);
  useLayoutEffect(() => {
    if (!waiting) {
      review(undefined);
      return;
    }
    if (!preview) {
      edit(r.draft.current);
      ref.current?.focus();
      if (range.current) ref.current?.setSelectionRange(...range.current);
      range.current = undefined;
    }
  }, [waiting, preview, r.draft]);
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [r.log, waiting, preview]);
  const longest = useMemo(() => longestLine(r.log), [r.log]);
  // Lines are reviewed before they reach the program. Returns whether they are.
  function reviewLines(field: HTMLInputElement, text: string) {
    const start = field.selectionStart ?? field.value.length,
      end = field.selectionEnd ?? start;
    const paste = previewPaste(text, field.value, start, end);
    if (!paste) return false;
    range.current = [start, end];
    review(paste);
    return true;
  }
  const clipboard = () => viewOf(scroll.current!).navigator.clipboard;
  const clipboardFailed = () =>
    notify(
      t("Clipboard unavailable. Use the keyboard shortcut instead."),
      "error",
    );
  async function pasteInput(field: HTMLInputElement) {
    try {
      const text = await clipboard().readText();
      // The program can end while the browser asks for permission.
      if (!text || !field.isConnected || reviewLines(field, text)) return;
      field.focus();
      // Unlike a new value, this can be undone with Ctrl+Z.
      field.ownerDocument.execCommand("insertText", false, text);
    } catch {
      clipboardFailed();
    }
  }
  function contextMenu(e: React.MouseEvent) {
    // The browser's own menu pastes without asking, and a long press on a
    // touchscreen selects text.
    if (
      (e.target as Element).closest("input, select") ||
      (e.nativeEvent as PointerEvent).pointerType === "touch"
    )
      return;
    const selection = e.currentTarget.ownerDocument.getSelection();
    // The page can have a selection elsewhere, such as in the editor.
    const selected = e.currentTarget.contains(selection?.anchorNode ?? null)
      ? String(selection)
      : "";
    const field = ref.current;
    openMenu(
      e,
      terminalActions({
        copySelection: selected
          ? () => void clipboard().writeText(selected).catch(clipboardFailed)
          : undefined,
        copyAll: r.log.length ? copyAll : undefined,
        paste: field ? () => void pasteInput(field) : undefined,
        clear: r.log.length ? r.clear : undefined,
        plants: s.terminalLife,
        showPlants,
      }),
    );
  }
  return (
    <div className="console-area" onContextMenu={contextMenu}>
      {s.terminalLife && (
        <TerminalLife
          longest={longest}
          hidden={waiting || (!!r.log.length && !!r.missingAction)}
          font={s.font}
          characterWidth={codeFonts[s.codeFont].width}
        />
      )}
      <div
        className="console"
        ref={scroll}
        onClick={(e) => {
          const page = e.currentTarget.ownerDocument;
          if (!page.getSelection()?.toString()) ref.current?.focus();
        }}
      >
        {!r.log.length && (
          <div className="ready-line">
            <span className="mint">❯</span> {r.busy ? r.status : t("Ready")}
          </div>
        )}
        {r.log.map((e, i) => (
          <span key={i} className={"chunk " + e.kind}>
            {e.kind === "cmd" && <b className="mint">❯ </b>}
            {e.text}
          </span>
        ))}
        {waiting && preview && (
          <PastePreview
            paste={preview}
            cancel={() => review(undefined)}
            send={() => {
              range.current = undefined;
              edit(preview.draft);
              r.paste(preview);
              review(undefined);
            }}
          />
        )}
        {waiting && !preview && (
          <form
            className="stdin"
            onSubmit={(e) => {
              e.preventDefault();
              r.input(line);
              edit("");
            }}
          >
            <span className="mint">❯</span>
            <input
              aria-label={t("Program input")}
              ref={ref}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={line}
              onChange={(e) => {
                r.draft.current = e.target.value;
                edit(e.target.value);
              }}
              onPaste={(e) => {
                const text = e.clipboardData.getData("text/plain");
                if (reviewLines(e.currentTarget, text)) e.preventDefault();
              }}
              placeholder={t("Enter input")}
              onKeyDown={(e) => {
                if (e.key === "d" && e.ctrlKey) {
                  e.preventDefault();
                  r.input(null);
                  edit("");
                }
              }}
            />
            <button
              type="button"
              onClick={() => {
                r.input(null);
                edit("");
              }}
              title={t("Send end of file (Ctrl+D)")}
            >
              {"EOF"}
            </button>
          </form>
        )}
        {!r.busy && r.log.length > 0 && r.repeatLabel && (
          <div className="repeat-action">
            <button className="rerun" onClick={() => r.rerun()}>
              {r.repeatLabel}
            </button>
            {r.linkReport?.automatic && (
              <button className="rerun" onClick={() => r.show("Problems")}>
                {t("Choose source files")}
              </button>
            )}
            <small>{t("Uses the latest edits and settings")}</small>
          </div>
        )}
        {!r.busy && r.log.length > 0 && r.missingAction && (
          <div>
            <p role="status">
              {t(
                "Previous target unavailable. Choose a new target for {action}.",
                { action: t(r.missingAction) },
              )}
            </p>
            {r.alternatives.length ? (
              <form
                className="repeat-action"
                onSubmit={(e) => {
                  e.preventDefault();
                  r.rerun(String(new FormData(e.currentTarget).get("target")));
                }}
              >
                <select
                  name="target"
                  aria-label={t("New target")}
                  required
                  defaultValue=""
                >
                  <option value="" disabled>
                    {t("Choose a target…")}
                  </option>
                  {r.alternatives.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <button type="submit">{t(r.missingAction)}</button>
              </form>
            ) : (
              <p>{t("Open a runnable file or cell first.")}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
function resizeStart(
  e: React.PointerEvent,
  el: RefObject<HTMLDivElement | null>,
  side: boolean,
) {
  if (e.button !== 0 || !el.current) return;
  const node = el.current,
    parent = node.parentElement!;
  const bounds = parent.getBoundingClientRect(),
    scale = interfaceScale();
  const move = (evt: PointerEvent) => {
    const value = side
      ? isReversed(node)
        ? evt.clientX - bounds.left
        : bounds.right - evt.clientX
      : bounds.bottom - evt.clientY;
    // Save the design size, so it still fits on another screen.
    const size = Math.floor(
      Math.max(
        side ? 260 : 115,
        Math.min(value, (side ? bounds.width : bounds.height) * 0.82) / scale,
      ),
    );
    node.style.setProperty(side ? "--tw" : "--th", rem(size));
    try {
      localStorage.setItem(side ? "clover.tw" : "clover.th", String(size));
    } catch {}
  };
  window.addEventListener("pointermove", move);
  window.addEventListener(
    "pointerup",
    () => window.removeEventListener("pointermove", move),
    { once: true },
  );
}
export function Terminal({
  r,
  s,
  openSource,
  dock,
  detach,
  pin,
  onTop,
  reattach,
  problems,
  onProblem,
  addHeaderFolder,
  notify,
  jumpToAnalysis,
  openMenu,
  showPlants,
}: Props) {
  const [menu, toggle] = useState(false),
    ref = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState([0, 0]);
  const detached = !!reattach;
  const side = !detached && s.dock === "Right",
    floating = !detached && s.dock === "Floating",
    max = !detached && s.dock === "Full screen";
  const prev = useRef<Dock>("Bottom");
  useLayoutEffect(() => {
    try {
      for (const key of ["tw", "th"]) {
        const size = Number(localStorage.getItem("clover." + key));
        if (size > 0) ref.current!.style.setProperty("--" + key, rem(size));
      }
    } catch {}
    return terminalMotion(ref.current!);
  }, []);
  const panels: Panel[] = ["Terminal", "Problems"];
  if (r.profile) panels.unshift("Profiler");
  if (r.coverage) panels.unshift("Coverage");
  if (r.visualization) panels.unshift("Visualizer");
  if (r.plots.length || r.charts.length) panels.push("Plot");
  if (r.pictures.length) panels.push("Pictures");
  if (r.sounds.length) panels.push("Sounds");
  if (r.frame) panels.push("Graphics");
  if (r.artifacts.length) panels.push("Files");
  const current = r.panel && panels.includes(r.panel) ? r.panel : "Terminal";
  async function copyAll() {
    try {
      // The clipboard only accepts the window in use.
      await viewOf(ref.current!).navigator.clipboard.writeText(
        r.log.map((e) => e.text + (e.kind === "out" ? "" : "\n")).join(""),
      );
      notify(t("Terminal copied"));
    } catch {
      notify(t("Clipboard unavailable"), "error");
    }
  }
  function drag(e: React.PointerEvent) {
    if (!floating || (e.target as HTMLElement).closest("button")) return;
    const b = ref.current!.getBoundingClientRect();
    const move = (p: PointerEvent) =>
      setOffset([
        Math.max(
          -b.left,
          Math.min(innerWidth - b.right, p.clientX - e.clientX),
        ) + offset[0],
        Math.max(
          -b.top,
          Math.min(innerHeight - b.bottom, p.clientY - e.clientY),
        ) + offset[1],
      ]);
    window.addEventListener("pointermove", move);
    window.addEventListener(
      "pointerup",
      () => window.removeEventListener("pointermove", move),
      { once: true },
    );
  }
  return (
    <div
      ref={ref}
      className={
        "terminal " +
        (detached
          ? "detached"
          : side
            ? "right"
            : floating
              ? "floating"
              : max
                ? "max"
                : "bottom")
      }
      style={
        floating
          ? { transform: `translate(${offset[0]}px,${offset[1]}px)` }
          : undefined
      }
    >
      {!max && !floating && !detached && (
        <div
          className="resizer"
          onPointerDown={(e) => resizeStart(e, ref, side)}
        />
      )}
      <div className="term-head" onPointerDown={drag}>
        <div className="term-tabs">
          {panels.map((panel) => (
            <button
              key={panel}
              className={current === panel ? "selected" : ""}
              onClick={() => r.show(panel)}
            >
              {panel === "Terminal" && <TerminalIcon />}
              {t(panelNames[panel])}
              {panel === "Problems" && (
                <span className="count">{problems.length}</span>
              )}
            </button>
          ))}
        </div>
        <div className="term-tools">
          {current === "Terminal" && (
            <>
              <IconButton
                label={t("Copy terminal")}
                textLabel={t("Copy")}
                onClick={copyAll}
              >
                <Copy />
              </IconButton>
              <IconButton
                label={t("Clear terminal")}
                textLabel={t("Clear")}
                onClick={r.clear}
              >
                <Trash2 />
              </IconButton>
            </>
          )}
          {reattach ? (
            <>
              <IconButton
                label={t("Keep on top")}
                textLabel={t("Pin")}
                title={
                  pin
                    ? onTop
                      ? t("Stop keeping this window on top")
                      : t("Keep this window on top")
                    : t(
                        "This browser cannot keep a window on top. Firefox, Chrome and Edge can.",
                      )
                }
                disabled={!pin}
                aria-pressed={onTop}
                className={onTop ? "mint" : ""}
                onClick={onTop ? detach : pin}
              >
                <Pin fill={onTop ? "currentColor" : "none"} />
              </IconButton>
              <IconButton
                label={t("Return to main window")}
                textLabel={t("Return")}
                onClick={reattach}
              >
                <Undo2 />
              </IconButton>
            </>
          ) : (
            <>
              <button
                className="dock-button"
                aria-label={t("Terminal position")}
                title={t("Terminal position")}
                onClick={() => toggle(!menu)}
              >
                {s.density === "text" ? (
                  t("Dock")
                ) : (
                  <>
                    <PanelBottom />
                    <ChevronDown size={11} />
                  </>
                )}
              </button>
              <IconButton
                label={max ? t("Restore terminal") : t("Maximize terminal")}
                textLabel={max ? t("Restore") : t("Max")}
                onClick={() => {
                  if (!max) prev.current = s.dock;
                  dock(max ? prev.current : "Full screen");
                }}
              >
                {max ? <Minimize2 /> : <Maximize2 />}
              </IconButton>
              <IconButton
                label={t("Close panel")}
                textLabel={t("Close")}
                onClick={() => r.setPanel(null)}
              >
                <X />
              </IconButton>
            </>
          )}
        </div>
        {menu && (
          <>
            <div className="curtain" onPointerDown={() => toggle(false)} />
            <div className="popover dock-menu" ref={pop}>
              {docks.map((d, i) => {
                const Icon = dockIcons[i];
                return (
                  <button
                    key={d}
                    className={s.dock === d ? "mint" : ""}
                    onClick={() => {
                      dock(d);
                      toggle(false);
                    }}
                  >
                    <Icon />
                    {t(d)}
                  </button>
                );
              })}
              {detach && (
                <button
                  className="menu-divider"
                  onClick={() => {
                    toggle(false);
                    detach();
                  }}
                >
                  <AppWindow />
                  {t("New window")}
                </button>
              )}
              {pin && (
                <button
                  onClick={() => {
                    toggle(false);
                    pin();
                  }}
                >
                  <Pin />
                  {t("Window on top")}
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {current === "Profiler" && r.profile && (
        <Profiler report={r.profile} jump={jumpToAnalysis} />
      )}
      {current === "Coverage" && r.coverage && (
        <Coverage report={r.coverage} jump={jumpToAnalysis} />
      )}
      {current === "Visualizer" && r.visualization && (
        <Visualizer
          view={r.visualization}
          index={r.stepIndex}
          setIndex={r.setStepIndex}
        />
      )}
      {current === "Terminal" && (
        <Console {...{ r, s, notify, copyAll, openMenu, showPlants }} />
      )}
      {current === "Problems" && (
        <div className="problems">
          {r.selection && (
            <div className="link-selection">
              {t("Selected sources · {files}", {
                files: [r.selection.target, ...r.selection.extra]
                  .map(
                    (id) =>
                      r.sources.find((f) => f.id === id)?.name ??
                      t("(removed)"),
                  )
                  .join(", "),
              })}
              <button
                className="link"
                disabled={r.busy}
                onClick={() => r.chooseSources()}
              >
                {t("Reset file selection")}
              </button>
            </div>
          )}
          {problems.length === 0
            ? t("No problems reported.")
            : problems.map((p, i) => (
                <Fragment key={i}>
                  <button onClick={() => onProblem(p)}>
                    <span className={p.severity}>
                      {t(severities[p.severity])}
                    </span>
                    <b>{p.file && `${p.file}:${p.line}:${p.col}`}</b>
                    {p.message}
                    {p.hint && <span className="format-hint">{p.hint}</span>}
                  </button>
                  {p.folders && (
                    <div className="problem-fixes">
                      {p.folders.slice(0, 4).map((folder) => (
                        <button
                          key={folder}
                          className="link"
                          disabled={r.busy}
                          onClick={() => addHeaderFolder(folder)}
                        >
                          {t("Look for headers in {folder}", { folder })}
                        </button>
                      ))}
                    </div>
                  )}
                </Fragment>
              ))}
          {r.linkReport && (
            <LinkerHelp runner={r} report={r.linkReport} open={openSource} />
          )}
        </div>
      )}
      {current === "Plot" && (
        <div className="term-plot">
          <Plots series={r.plots} charts={r.charts} />
        </div>
      )}
      {current === "Pictures" && (
        <div className="term-media">
          <Pictures pictures={r.pictures} />
        </div>
      )}
      {current === "Sounds" && (
        <div className="term-media">
          <Sounds sounds={r.sounds} />
        </div>
      )}
      {current === "Graphics" && r.frame && <Graphics r={r} />}
      {current === "Files" && (
        <div className="problems">
          {r.artifacts.map((f, i) => (
            <button key={i} onClick={() => download(basename(f.name), f.data)}>
              <ExternalLink />
              {f.name} · {f.data.length} B
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
