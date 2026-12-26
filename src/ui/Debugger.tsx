import { Bug, ChevronRight, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { plural, t, translateMessage } from "../i18n/translate";
import type { Doc } from "../model";
import { basename } from "../paths";
import type { Row, Stopped } from "../runtime/debugger/protocol";
import type { Debugger as DebuggerState } from "../workbench/useDebugger";
import { IconButton } from "./common";
import { Fold } from "./Fold";
import "./debugger.css";

function Section({
  title,
  count,
  children,
  closed = false,
}: {
  title: string;
  count?: number;
  children: ReactNode;
  closed?: boolean;
}) {
  const [open, setOpen] = useState(!closed);
  return (
    <section aria-label={title}>
      <h3>
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          <ChevronRight className={open ? "turned" : ""} />
          {title}
          {count !== undefined && <span>{count}</span>}
        </button>
      </h3>
      <Fold open={open}>{children}</Fold>
    </section>
  );
}

/** The values before the last step, to show which ones changed. */
function valuesIn(rows: Row[], found = new Map<string, string>()) {
  for (const { path, value, rows: inner } of rows) {
    found.set(path, value);
    if (inner) valuesIn(inner, found);
  }
  return found;
}
function useEarlier(stopped: Stopped | undefined) {
  const last = useRef<{ stop: string; values: Map<string, string> }>(undefined);
  const earlier = useRef<Map<string, string>>(undefined);
  if (stopped) {
    const { threads, thread, frame, variables, globals, watches } = stopped;
    const frames = threads.find(({ id }) => id === thread)?.frames ?? [];
    // The same function, called from the same place, at another moment.
    const around = JSON.stringify([
      thread,
      frames.slice(frame).map(({ name }) => name),
    ]);
    const stop = around + JSON.stringify(frames[frame] ?? "");
    const values = valuesIn([...variables, ...globals, ...watches]);
    if (last.current?.stop !== stop)
      earlier.current = last.current?.stop.startsWith(around)
        ? last.current.values
        : undefined;
    last.current = { stop, values };
  }
  return earlier.current;
}

function Rows({
  rows,
  depth = 0,
  toggle,
  earlier,
  extra,
}: {
  rows: Row[];
  depth?: number;
  toggle: (path: string) => void;
  earlier?: Map<string, string>;
  extra?: (row: Row) => ReactNode;
}) {
  return (
    <ul className="debug-rows" role={depth ? "group" : "tree"}>
      {rows.map((row) => {
        const before = earlier?.get(row.path);
        const changed = before !== undefined && before !== row.value;
        const text = (
          <>
            <code>{row.name}</code>
            {row.problem ? (
              <span className="problem">{translateMessage(row.problem)}</span>
            ) : (
              <output className={changed ? "changed" : ""}>{row.value}</output>
            )}
          </>
        );
        return (
          <li
            key={row.path}
            role="treeitem"
            aria-expanded={row.inside ? !!row.rows : undefined}
          >
            <div
              className="debug-row"
              title={[row.type, row.value].filter(Boolean).join("\n")}
              style={{ "--depth": depth } as React.CSSProperties}
            >
              {row.inside ? (
                <button onClick={() => toggle(row.path)}>
                  <ChevronRight className={row.rows ? "turned" : ""} />
                  {text}
                </button>
              ) : (
                <span>{text}</span>
              )}
              {extra?.(row)}
            </div>
            {row.rows && (
              <Rows
                rows={row.rows}
                depth={depth + 1}
                toggle={toggle}
                earlier={earlier}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Watches({
  debug,
  earlier,
}: {
  debug: DebuggerState;
  earlier?: Map<string, string>;
}) {
  const [draft, setDraft] = useState("");
  const { watches, stopped } = debug;
  const remove = (name: string) => (
    <IconButton
      label={t("Remove watch {name}", { name })}
      textLabel={t("Remove")}
      onClick={() =>
        debug.setWatches(watches.filter((watch) => watch !== name))
      }
    >
      <X />
    </IconButton>
  );
  const rows =
    stopped?.watches ??
    watches.map((name) => ({
      name,
      value: "",
      type: "",
      path: "watch/" + name,
      inside: false,
    }));
  return (
    <>
      <Rows
        rows={rows}
        toggle={debug.toggleRow}
        earlier={earlier}
        extra={({ name }) => remove(name)}
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const text = draft.trim();
          if (text && !watches.includes(text))
            debug.setWatches([...watches, text]);
          setDraft("");
        }}
      >
        <input
          aria-label={t("Watch expression")}
          placeholder="list->size * 2"
          maxLength={200}
          value={draft}
          spellCheck={false}
          autoCapitalize="off"
          onChange={(event) => setDraft(event.target.value)}
        />
        <IconButton
          type="submit"
          label={t("Add watch")}
          textLabel={t("Add")}
          disabled={!draft.trim()}
        >
          <Plus />
        </IconButton>
      </form>
    </>
  );
}

function Breakpoints({
  debug,
  files,
  open,
  editing,
  edit,
}: {
  debug: DebuggerState;
  files: Doc[];
  open: (doc: Doc, line: number) => void;
  // The one whose condition is being written, as "id:line".
  editing?: string;
  edit: (place?: string) => void;
}) {
  const own = files.flatMap((doc) =>
    doc.cells
      ? []
      : (debug.marks[doc.id] ?? []).map((mark) => ({ doc, ...mark })),
  );
  if (!own.length)
    return <p>{t("Click beside the number of a line to stop there.")}</p>;
  return (
    <ul className="debug-stops">
      {own.map(({ doc, line, condition }) => {
        const place = `${doc.id}:${line}`;
        const name = `${basename(doc.name)}:${line}`;
        const source = doc.source.split("\n", line)[line - 1]?.trim();
        return (
          <li key={place}>
            <div className="debug-row">
              <button onClick={() => open(doc, line)} title={doc.name}>
                <span
                  className={"cm-stop" + (condition ? " conditional" : "")}
                />
                <b>{name}</b>
                <code>{source}</code>
              </button>
              <IconButton
                label={t("Condition of {name}", { name })}
                textLabel={t("Condition")}
                aria-expanded={editing === place}
                onClick={() => edit(editing === place ? undefined : place)}
              >
                <Pencil />
              </IconButton>
              <IconButton
                label={t("Remove breakpoint {name}", { name })}
                textLabel={t("Remove")}
                onClick={() => debug.toggle(doc.id, line)}
              >
                <X />
              </IconButton>
            </div>
            {editing === place ? (
              <Condition
                text={condition ?? ""}
                save={(text) => {
                  debug.setCondition(doc.id, line, text);
                  edit();
                }}
                close={() => edit()}
              />
            ) : (
              condition && (
                <small>{t("Only if {condition}", { condition })}</small>
              )
            )}
          </li>
        );
      })}
    </ul>
  );
}
function Condition({
  text,
  save,
  close,
}: {
  text: string;
  save: (text: string) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(text);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save(draft);
      }}
    >
      <input
        ref={input}
        aria-label={t("Stop only if")}
        placeholder="i == 10 && list != NULL"
        value={draft}
        maxLength={200}
        spellCheck={false}
        autoCapitalize="off"
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          close();
        }}
      />
      <button type="submit">{t("Save")}</button>
    </form>
  );
}

export function DebuggerPanel({
  debug,
  files,
  start,
  open,
  editing,
  edit,
}: {
  debug: DebuggerState;
  files: Doc[];
  // Missing while nothing can start.
  start?: () => void;
  open: (doc: Doc, line: number) => void;
  editing?: string;
  edit: (place?: string) => void;
}) {
  const { stopped, active } = debug;
  const earlier = useEarlier(stopped);
  const count = files.reduce(
    (sum, { id, cells }) => sum + (cells ? 0 : (debug.marks[id]?.length ?? 0)),
    0,
  );
  return (
    <div className="side-body debugger">
      {!active && (
        <button className="primary start" onClick={start} disabled={!start}>
          <Bug />
          {t("Start the debugger")}
        </button>
      )}
      {active && !stopped && (
        <p role="status">{t("The program is running.")}</p>
      )}
      {stopped && (
        <>
          <Section title={t("Variables")}>
            {stopped.variables.length ? (
              <Rows
                rows={stopped.variables}
                toggle={debug.toggleRow}
                earlier={earlier}
              />
            ) : (
              <p>{t("This function has no variables yet.")}</p>
            )}
          </Section>
          {stopped.globals.length > 0 && (
            <Section title={t("Global variables")} closed>
              <Rows
                rows={stopped.globals}
                toggle={debug.toggleRow}
                earlier={earlier}
              />
            </Section>
          )}
        </>
      )}
      <Section title={t("Watches")}>
        <Watches debug={debug} earlier={earlier} />
      </Section>
      {stopped && (
        <Section title={t("Call stack")}>
          {stopped.threads.map(({ id, frames, hidden }) => (
            <div key={id}>
              {stopped.threads.length > 1 && (
                <h4>
                  {id === 0
                    ? t("Main thread")
                    : t("Thread {number}", { number: id })}
                </h4>
              )}
              <ol className="debug-frames">
                {frames.map((frame, index) => {
                  const current =
                    id === stopped.thread && index === stopped.frame;
                  const doc = files.find(({ name }) => name === frame.file);
                  return (
                    <li key={index}>
                      <button
                        className={current ? "current" : ""}
                        aria-current={current || undefined}
                        title={`${frame.name}\n${frame.file}:${frame.line}`}
                        onClick={() => {
                          debug.choose(id, index);
                          if (doc) open(doc, frame.line);
                        }}
                      >
                        <code>{frame.name}</code>
                        <small>
                          {basename(frame.file)}:{frame.line}
                        </small>
                      </button>
                    </li>
                  );
                })}
              </ol>
              {hidden > 0 && (
                <p>
                  {plural(
                    hidden,
                    "{count} more function",
                    "{count} more functions",
                  )}
                </p>
              )}
            </div>
          ))}
        </Section>
      )}
      <Section title={t("Breakpoints")} count={count || undefined}>
        <Breakpoints
          debug={debug}
          files={files}
          open={open}
          editing={editing}
          edit={edit}
        />
        {count > 1 && (
          <button className="link" onClick={debug.clear}>
            <Trash2 />
            {t("Remove all breakpoints")}
          </button>
        )}
      </Section>
    </div>
  );
}
