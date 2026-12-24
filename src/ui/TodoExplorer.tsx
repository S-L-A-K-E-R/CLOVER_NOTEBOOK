import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, ListTodo } from "lucide-react";
import { tasks, tags } from "../editor/tasks";
import type { Doc } from "../model";
import type { Location } from "./Sidebar";
import { FileIcon } from "./common";
import { Fold } from "./Fold";
import "./todo.css";
import { msg, plural, t } from "../i18n/translate";

const examples: Record<(typeof tags)[number], string> = {
  TODO: msg("check input"),
  FIXME: msg("wrong total"),
  BUG: msg("crash on empty file"),
};

function Examples() {
  return (
    <div className="task-examples">
      <p>{t("Write a comment like one of these:")}</p>
      <ul>
        {tags.map((tag) => (
          <li key={tag}>
            <code>
              {"// "}
              <b data-tag={tag}>{tag}</b>: {t(examples[tag])}
            </code>
          </li>
        ))}
      </ul>
    </div>
  );
}

const storageKey = "clover.taskHint";
function savedHint() {
  try {
    return localStorage.getItem(storageKey) === "open";
  } catch {
    return false;
  }
}

// Keeps the examples within reach below the tasks.
function Hint() {
  const [open, setOpen] = useState(savedHint);
  function toggle() {
    setOpen(!open);
    try {
      localStorage.setItem(storageKey, open ? "closed" : "open");
    } catch {
      // Keep folding available when browser storage is disabled.
    }
  }
  return (
    <div className="task-hint">
      <button className="outline-title" aria-expanded={open} onClick={toggle}>
        {open ? <ChevronDown /> : <ChevronRight />}
        {t("How to add a task")}
      </button>
      <Fold open={open} className="task-hint-body">
        <Examples />
      </Fold>
    </div>
  );
}

export function TodoExplorer({
  files,
  open,
}: {
  files: Doc[];
  open: (where: Location) => void;
}) {
  const [query, search] = useState("");
  const [tag, filter] = useState("");
  const all = useMemo(() => tasks(files), [files]);
  const term = query.trim().toLowerCase();
  const matches = all.filter(
    (t) =>
      (!tag || tag === t.tag) &&
      [t.doc.name, t.detail, t.tag].some((s) => s.toLowerCase().includes(term)),
  );
  const groups = new Map<Doc, typeof matches>();
  for (const item of matches.slice(0, 500)) {
    const list = groups.get(item.doc) ?? [];
    list.push(item);
    groups.set(item.doc, list);
  }
  return (
    <section className="tasks" aria-label={t("Workspace tasks")}>
      <div className="side-body task-list">
        <input
          type="search"
          aria-label={t("Filter tasks")}
          placeholder={t("Filter by text or file")}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="task-tags">
          {tags.map((t) => (
            <button
              key={t}
              data-tag={t}
              aria-pressed={tag === t}
              onClick={() => filter(tag === t ? "" : t)}
            >
              {t} <b>{all.filter((item) => item.tag === t).length}</b>
            </button>
          ))}
        </div>
        {!all.length ? (
          <div className="tasks-empty">
            <ListTodo />
            <Examples />
          </div>
        ) : (
          <p role="status">
            {plural(matches.length, "{count} task", "{count} tasks")}
            {matches.length > 500 ? " · " + t("Showing first 500") : ""}
          </p>
        )}
        {[...groups].map(([doc, items]) => (
          <details open key={doc.id}>
            <summary>
              <FileIcon name={doc.name} />
              {doc.name} <span>{items.length}</span>
            </summary>
            {items.map(({ tag, cell, number, line, col, detail }) => (
              <button
                className="task-item"
                key={[cell, line, col].join("-")}
                onClick={() => open({ doc, cell, line, col, len: tag.length })}
              >
                <span>
                  <b data-tag={tag}>{tag}</b>{" "}
                  {cell ? t("Cell {number}", { number }) + " · " : ""}L{line}
                </span>
                {detail && <span>{detail}</span>}
              </button>
            ))}
          </details>
        ))}
      </div>
      {all.length > 0 && <Hint />}
    </section>
  );
}
