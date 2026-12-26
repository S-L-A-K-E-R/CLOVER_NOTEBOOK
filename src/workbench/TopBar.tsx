import { useContext } from "react";
import {
  Bug,
  ChevronDown,
  MoreHorizontal,
  PanelLeft,
  Play,
  Search,
  ShieldCheck,
  Square,
  SquareTerminal,
} from "lucide-react";
import type { Language } from "../language";
import {
  cppStandards,
  cppStandardYears,
  standards,
  standardYears,
  type Doc,
  type Settings,
} from "../model";
import type { Runner } from "../runtime/useRunner";
import { BrandSignature } from "../ui/Brand";
import { IconButton, keyHint, TextOnly } from "../ui/common";
import { isRunnable } from "../workspace";
import type { MenuAt } from "./Menu";
import {
  menuNames,
  type Action,
  type Commands,
  type MenuName,
  type Menus,
} from "./types";
import { keyNames, t } from "../i18n/translate";

export function TopBar({
  file,
  language,
  settings: s,
  runner: r,
  menus,
  openMenu,
  menuAt,
  commands: c,
}: {
  file?: Doc;
  language: Language;
  settings: Settings;
  runner: Runner;
  menus: Menus;
  // The id of the menu that is open, if any.
  openMenu?: string;
  menuAt: MenuAt;
  commands: Commands;
}) {
  const textOnly = useContext(TextOnly);
  const canRun = isRunnable(file);
  const cpp = language === "c++";
  const chooseStandard: Action[] = cpp
    ? cppStandards
        .filter((id) => id.startsWith("c"))
        .map((cppStandard) => ({
          label: cppStandard.toUpperCase(),
          year: cppStandardYears[cppStandard],
          do: () => c.changeSettings({ cppStandard }),
        }))
    : standards
        .filter((id) => id.startsWith("c"))
        .map((standard) => ({
          label: standard.toUpperCase(),
          year: standardYears[standard],
          do: () => c.changeSettings({ standard }),
        }));
  return (
    <header className="top">
      <BrandSignature notebook={!!file?.cells} />
      <nav className="menubar">
        {Object.entries(menus).map(([label, items]) => (
          <button
            key={label}
            className={openMenu === label ? "picked" : ""}
            onClick={(e) => menuAt(label, items, e)}
          >
            {t(menuNames[label as MenuName])}
          </button>
        ))}
      </nav>
      <button
        className="quick"
        onClick={() => c.showDialog({ type: "palette" })}
        aria-label={t("Search files and commands")}
      >
        <Search />
        <span>{t("Search files and commands")}</span>
        {keyHint("Ctrl K")}
      </button>
      <span className="fill" />
      <IconButton
        label={t("Command palette")}
        textLabel={t("Commands")}
        className="mini-search"
        onClick={() => c.showDialog({ type: "palette" })}
      >
        <Search />
      </IconButton>
      <div className="layout-btns">
        <IconButton
          label={t("Toggle sidebar")}
          textLabel={t("Sidebar")}
          onClick={c.toggleSidebar}
        >
          <PanelLeft />
        </IconButton>
        <IconButton
          label={t("Toggle terminal")}
          textLabel={t("Terminal")}
          onClick={() => c.togglePanel()}
          className={r.panel ? "mint" : ""}
        >
          <SquareTerminal />
        </IconButton>
      </div>
      <span className="separator" />
      <button
        className="std"
        aria-label={cpp ? t("C++ standard") : t("C standard")}
        onClick={(e) =>
          menuAt(
            "standard",
            [
              ...chooseStandard,
              {
                label: t("More compiler settings…"),
                do: () => c.showSettings(1),
              },
            ],
            e,
            true,
          )
        }
      >
        {(cpp ? s.cppStandard : s.standard).toUpperCase()}
        <ChevronDown />
      </button>
      <IconButton
        label={t("Run with checks")}
        textLabel={t("Checks")}
        title={
          s.runChecks
            ? t("Checks are on: a run stops at mistakes with memory or numbers")
            : t("Run with checks: stop at mistakes with memory or numbers")
        }
        className={"checks" + (s.runChecks ? " mint" : "")}
        aria-pressed={s.runChecks}
        onClick={() => c.changeSettings({ runChecks: !s.runChecks })}
      >
        <ShieldCheck />
      </IconButton>
      {!file?.cells && (
        <IconButton
          label={t("Debug program")}
          textLabel={t("Debug")}
          title={t("Debug: stop at breakpoints and look at values ({key})", {
            key: keyNames("Ctrl + F8"),
          })}
          className="debug"
          disabled={r.busy || !canRun}
          onClick={c.debug}
        >
          <Bug />
        </IconButton>
      )}
      <div className={"run " + (r.busy ? "stop" : "")}>
        <button
          disabled={!r.busy && !canRun}
          onClick={() => (r.busy ? c.stop() : c.run())}
          title={
            r.busy
              ? t("Stop (Shift+F8)")
              : file?.cells
                ? t("Run all cells from a fresh session (F8)")
                : t("Run (F8)")
          }
        >
          {r.busy ? (
            <Square fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
          {r.busy ? t("Stop") : file?.cells ? t("Run All") : t("Run")}
        </button>
        <button
          title={t("Run options")}
          aria-label={t("Run options")}
          aria-haspopup="menu"
          aria-expanded={openMenu === "run-options"}
          onClick={(e) => menuAt("run-options", menus.Run, e, true)}
        >
          {textOnly ? t("More") : <ChevronDown />}
        </button>
      </div>
      <IconButton
        label={t("All commands")}
        textLabel={t("Menu")}
        className="mobile-menu"
        onClick={() => c.showDialog({ type: "palette" })}
      >
        <MoreHorizontal />
      </IconButton>
    </header>
  );
}
