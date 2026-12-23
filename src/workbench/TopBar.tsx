import { useContext } from "react";
import {
  ChevronDown,
  MoreHorizontal,
  PanelLeft,
  Play,
  Search,
  Square,
  SquareTerminal,
} from "lucide-react";
import {
  availableStandard,
  standards,
  standardYears,
  type Doc,
  type Settings,
} from "../model";
import type { Runner } from "../runtime/useRunner";
import { BrandSignature } from "../ui/Brand";
import { IconButton, TextOnly } from "../ui/common";
import { isRunnable } from "../workspace";
import type { MenuAt } from "./Menu";
import type { Commands, Menus } from "./types";

export function TopBar({
  file,
  settings: s,
  runner: r,
  menus,
  openMenu,
  menuAt,
  commands: c,
}: {
  file?: Doc;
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
            {label}
          </button>
        ))}
      </nav>
      <button
        className="quick"
        onClick={() => c.showDialog({ type: "palette" })}
        aria-label="Search files and commands"
      >
        <Search />
        <span>Search files and commands</span>
        <kbd>Ctrl K</kbd>
      </button>
      <span className="fill" />
      <IconButton
        label="Command palette"
        textLabel="Commands"
        className="mini-search"
        onClick={() => c.showDialog({ type: "palette" })}
      >
        <Search />
      </IconButton>
      <div className="layout-btns">
        <IconButton
          label="Toggle sidebar"
          textLabel="Sidebar"
          onClick={c.toggleSidebar}
        >
          <PanelLeft />
        </IconButton>
        <IconButton
          label="Toggle terminal"
          textLabel="Terminal"
          onClick={() => c.togglePanel()}
          className={r.panel ? "mint" : ""}
        >
          <SquareTerminal />
        </IconButton>
      </div>
      <span className="separator" />
      <button
        className="std"
        aria-label="C standard"
        onClick={(e) =>
          menuAt(
            "standard",
            [
              ...standards
                .filter((id) => id.startsWith("c"))
                .map((standard) => ({
                  label: standard.toUpperCase(),
                  year: standardYears[standard],
                  disabled: !availableStandard(standard),
                  comingSoon: !availableStandard(standard),
                  do: () => c.changeSettings({ standard }),
                })),
              { label: "More compiler settings…", do: () => c.showSettings(1) },
            ],
            e,
            true,
          )
        }
      >
        {s.standard.toUpperCase()}
        <ChevronDown />
      </button>
      <div className={"run " + (r.busy ? "stop" : "")}>
        <button
          disabled={!r.busy && !canRun}
          onClick={() => (r.busy ? c.stop() : c.run())}
          title={
            r.busy
              ? "Stop (Shift+F8)"
              : file?.cells
                ? "Run all cells from a fresh session (F8)"
                : "Run (F8)"
          }
        >
          {r.busy ? (
            <Square fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
          {r.busy ? "Stop" : file?.cells ? "Run All" : "Run"}
        </button>
        <button
          title="Run options"
          aria-label="Run options"
          aria-haspopup="menu"
          aria-expanded={openMenu === "run-options"}
          onClick={(e) => menuAt("run-options", menus.Run, e, true)}
        >
          {textOnly ? "More" : <ChevronDown />}
        </button>
      </div>
      <IconButton
        label="All commands"
        textLabel="Menu"
        className="mobile-menu"
        onClick={() => c.showDialog({ type: "palette" })}
      >
        <MoreHorizontal />
      </IconButton>
    </header>
  );
}
