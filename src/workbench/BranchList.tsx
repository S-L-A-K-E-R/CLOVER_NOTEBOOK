import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  GitBranch,
  LoaderCircle,
  Plus,
} from "lucide-react";
import { VisibleRows } from "../ui/VisibleRows";
import type { Dialog } from "./types";
import type { RepositoryState } from "./useRepository";
import { t } from "../i18n/translate";

// Fewer branches than this are found at a glance.
const filterFrom = 9;

export function BranchButton({
  repository: { opened, busy, conflicts },
  open,
  toggle,
}: {
  repository: RepositoryState;
  open: boolean;
  toggle: () => void;
}) {
  const switching = busy === "switching";
  return (
    <button
      className="branch-button"
      aria-label={t("Branch {branch}", { branch: opened!.branch })}
      aria-expanded={open}
      disabled={!!busy || conflicts.length > 0}
      title={
        conflicts.length
          ? t("Solve the conflicts first, then switch branch")
          : t("{branch}: switch or create a branch", { branch: opened!.branch })
      }
      onClick={toggle}
    >
      {switching ? <LoaderCircle className="spin" /> : <GitBranch />}
      <span>{switching ? t("Switching…") : opened!.branch}</span>
      {open ? <ChevronUp /> : <ChevronDown />}
    </button>
  );
}

export function BranchList({
  repository: { opened, branches, connected, running, workspaces, current },
  close,
  showDialog,
}: {
  repository: RepositoryState;
  close: () => void;
  showDialog: (dialog: Dialog) => void;
}) {
  const [filter, setFilter] = useState("");
  const { found, listError, load, blocked } = branches;
  useEffect(() => void load(), []);
  // The current one first. It may be gone from GitHub.
  const all = [
    opened!.branch,
    ...(found ?? []).filter((name) => name !== opened!.branch),
  ];
  const wanted = filter.trim().toLowerCase();
  const shown = all.filter((name) => name.toLowerCase().includes(wanted));
  const inClover = new Set(
    workspaces
      .filter((w) => w !== current && w.repository!.id === opened!.id)
      .map((w) => w.repository!.branch),
  );
  async function choose(branch: string) {
    close();
    if ((await branches.switchTo(branch)) === "ask")
      showDialog({ type: "switch-branch", branch });
  }
  return (
    <>
      {all.length >= filterFrom && (
        <input
          aria-label={t("Find a branch")}
          placeholder={t("Find a branch")}
          autoCapitalize="none"
          spellCheck={false}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      <div role="group" aria-label={t("Branches")}>
        <VisibleRows
          rows={shown}
          rowKey={(name) => name}
          rowText={(name) => ({ text: name, indent: 0 })}
        >
          {(name) => {
            const isCurrent = name === opened!.branch;
            return (
              <div data-item={name}>
                <button
                  title={name}
                  aria-current={isCurrent || undefined}
                  disabled={blocked && !isCurrent}
                  onClick={() => (isCurrent ? close() : void choose(name))}
                >
                  {isCurrent && <Check />}
                  <span>{name}</span>
                  {inClover.has(name) && (
                    <small
                      title={t(
                        "Open in another workspace, with its own changes",
                      )}
                    >
                      {t("In Clover")}
                    </small>
                  )}
                </button>
              </div>
            );
          }}
        </VisibleRows>
      </div>
      {!shown.length && <p>{t("No branch found.")}</p>}
      {!found && !listError && <p role="status">{t("Loading branches…")}</p>}
      {listError && (
        <p className="error" role="alert">
          {listError}
        </p>
      )}
      {running && (
        <p>{t("Finish or stop the current run to switch branch.")}</p>
      )}
      {connected ? (
        <button
          onClick={() => {
            close();
            showDialog({ type: "new-branch" });
          }}
        >
          <Plus />
          {t("New branch…")}
        </button>
      ) : (
        <p>{t("Connect a GitHub account below to create branches.")}</p>
      )}
    </>
  );
}
