import { useState } from "react";
import { Plus, X, Pin } from "lucide-react";
import { IconButton } from "./common";
import type { Doc } from "../model";
import type { Runner } from "../runtime/useRunner";
import type { Values } from "../runtime/watch";
import { displayValue, expression } from "../editor/expression";
import "./variables.css";
import { t } from "../i18n/translate";

function evaluate(name: string, values: Values | undefined) {
  if (!values) return {};
  try {
    return { value: displayValue(expression(name)(values)) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
export function Variables({
  file,
  watches,
  busy,
}: {
  file?: Doc;
  watches: Runner["watches"];
  busy: boolean;
}) {
  const [draft, edit] = useState("");
  const [error, warn] = useState("");
  if (!file)
    return (
      <div className="side-body">
        <p>{t("Open a C or C++ file, or a notebook, to inspect variables.")}</p>
      </div>
    );
  const { active, configure } = watches;
  const { enabled, expressions, current, previous, sequence, notice } = active;
  const stale = !!current && active.stale;

  function pin(text: string) {
    const name = text.trim();
    try {
      expression(name);
      if (expressions.includes(name))
        throw Error(t("Already watching this expression."));
      if (expressions.length >= 32)
        throw Error(t("Remove a watch before adding more."));
      configure({ enabled: true, expressions: [...expressions, name] });
      edit("");
      warn("");
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function row(name: string, pinned: boolean) {
    const computed = pinned && !/^[a-zA-Z_]\w*$/.test(name);
    const now = evaluate(name, current),
      before = evaluate(name, previous);
    const changed =
      !stale &&
      now.value !== undefined &&
      before.value !== undefined &&
      before.value !== now.value;
    return (
      <div key={name} className="watch-row">
        <div>
          <code>{name}</code>
          {pinned ? (
            <IconButton
              label={t("Remove watch {name}", { name })}
              textLabel={t("Remove")}
              onClick={() =>
                configure({
                  enabled,
                  expressions: expressions.filter((x) => x !== name),
                })
              }
            >
              <X />
            </IconButton>
          ) : (
            <IconButton
              label={t("Watch {name}", { name })}
              textLabel={t("Watch")}
              disabled={expressions.includes(name) || busy}
              onClick={() => pin(name)}
            >
              <Pin />
            </IconButton>
          )}
        </div>
        <small>
          {stale && t("Previous") + " · "}
          {computed ? t("Simplified arithmetic") : t("Variable")}
        </small>
        <output
          key={sequence}
          className={changed ? "watch-changed" : now.error ? "unavailable" : ""}
        >
          {changed && (
            <span className="before" title={t("Previous capture")}>
              {before.value} →{" "}
            </span>
          )}
          <span className="current">{now.value ?? now.error ?? "—"}</span>
        </output>
      </div>
    );
  }
  return (
    <section className="side-body watches" aria-label={t("Variable watches")}>
      <strong title={file.name}>{file.name}</strong>
      <label>
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={() => configure({ enabled: !enabled, expressions })}
        />
        {t("Capture on Run")}
      </label>
      <p role="status" className={stale ? "capture-stale" : ""}>
        {stale && <b>{t("Previous capture · {sequence}.", { sequence })}</b>}
        {!enabled
          ? t("Enable capture or add a watch, then run your code.")
          : (notice ??
            (current
              ? t("Last successful capture · {sequence}", { sequence })
              : t("Run a program or cell to inspect its variables.")))}
      </p>
      <h3>{t("Watches")}</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          pin(draft);
        }}
      >
        <input
          aria-label={t("Watch expression")}
          placeholder="sum / n, a[i]…"
          maxLength={120}
          value={draft}
          onChange={(e) => {
            edit(e.target.value);
            warn("");
          }}
        />
        <IconButton
          type="submit"
          label={t("Add watch")}
          textLabel={t("Add")}
          disabled={busy || !draft.trim()}
        >
          <Plus />
        </IconButton>
      </form>
      {error && <p role="alert">{error}</p>}
      {expressions.length > 0 && (
        <p>
          {t(
            "Watch calculations use simplified arithmetic. They skip type conversions and unsigned wraparound. Check the captured values below.",
          )}
        </p>
      )}
      {expressions.map((name) => row(name, true))}
      <h3>
        {t("Captured values")} · {current?.size ?? 0}
      </h3>
      {current && [...current.keys()].map((name) => row(name, false))}
      {current?.size === 0 && (
        <p>{t("No supported initialized variables in scope.")}</p>
      )}
      <p>
        {t(
          "Numeric values and the first 32 elements of initialized arrays. Watch expressions are read-only and stay in this tab.",
        )}
      </p>
      {current && (
        <button
          className="link"
          onClick={() => watches.clear(file.id)}
          disabled={busy}
        >
          {t("Clear values")}
        </button>
      )}
    </section>
  );
}
