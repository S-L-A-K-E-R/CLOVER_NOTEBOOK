import { useEffect, useState } from "react";
import { Command as CommandIcon } from "lucide-react";
import { keyHint, Modal } from "../ui/common";
import type { Action } from "./types";
import { t } from "../i18n/translate";

export function Palette({
  items,
  close,
}: {
  items: Action[];
  close: () => void;
}) {
  const [query, search] = useState(""),
    [index, select] = useState(0);
  const matches = items.filter(
    (a) => !a.disabled && a.label.toLowerCase().includes(query.toLowerCase()),
  );
  function choose(action: Action) {
    close();
    action.do();
  }
  useEffect(() => {
    document
      .querySelector(".commands .picked")
      ?.scrollIntoView({ block: "nearest" });
  }, [index]);
  return (
    <Modal title={t("Search files and commands")} close={close}>
      <input
        data-focus
        placeholder={t("Type a filename or command…")}
        value={query}
        onChange={(e) => {
          search(e.target.value);
          select(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[index]) {
            e.preventDefault();
            choose(matches[index]);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            select(
              Math.max(
                0,
                Math.min(
                  matches.length - 1,
                  index + (e.key === "ArrowDown" ? 1 : -1),
                ),
              ),
            );
          }
        }}
      />
      <div className="commands">
        {matches.map((a, i) => (
          <button
            key={a.label}
            className={i === index ? "picked" : ""}
            onClick={() => choose(a)}
          >
            {a.icon ?? <CommandIcon />}
            {a.label}
            <span className="fill" />
            {a.checked !== undefined && (
              <small aria-hidden="true">{a.checked ? t("On") : t("Off")}</small>
            )}
            {a.key && keyHint(a.key)}
          </button>
        ))}
        {!matches.length && <p>{t("No results")}</p>}
      </div>
    </Modal>
  );
}
