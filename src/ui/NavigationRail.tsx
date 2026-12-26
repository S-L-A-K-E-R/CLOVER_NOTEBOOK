import { useContext, useEffect, useRef, useState } from "react";
import {
  Bug,
  Boxes,
  Eye,
  Files,
  FolderGit2,
  GitCommitVertical,
  History,
  Keyboard,
  ListTodo,
  Moon,
  Search,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { IconButton, TextOnly } from "./common";
import { arrowDirection, forward } from "./direction";
import { easeWidth, motionAllowed, motionTime } from "./motion";
import { interfaceScale, rem } from "./scale";
import type { Scheme } from "../themes";
import type { Side } from "./Sidebar";
import { msg, t } from "../i18n/translate";

const panels: [Side, LucideIcon][] = [
  [msg("Explorer"), Files],
  [msg("Search"), Search],
  [msg("GitHub"), FolderGit2],
  [msg("Commit"), GitCommitVertical],
  [msg("Libraries"), Boxes],
  [msg("History"), History],
  [msg("TODO Explorer"), ListTodo],
  [msg("Variables"), Eye],
  [msg("Debugger"), Bug],
];

const captions: Record<Side, string> = {
  Explorer: msg("Files"),
  Search: msg("Search"),
  GitHub: msg("GitHub"),
  Commit: msg("Commit"),
  Libraries: msg("Libs"),
  History: msg("History"),
  "TODO Explorer": msg("TODO"),
  Variables: msg("Vars"),
  Debugger: msg("Debug"),
};

// Widths here are design sizes. The interface scale is applied on display.
const storageKey = "clover.railWidth";
const revealAt = 115;
// Fits the longest title, "TODO Explorer". CSS ends the bar sooner when the
// titles are smaller, as in compact view.
const expandedWidth = 165;

// Zero lets CSS choose the compact width for the current breakpoint.
function snap(width: number) {
  return width >= revealAt ? expandedWidth : 0;
}

function savedWidth() {
  try {
    return snap(Number(localStorage.getItem(storageKey)));
  } catch {
    return 0;
  }
}

type Props = {
  narrow: boolean;
  side: Side | null;
  select: (side: Side) => void;
  shortcuts: () => void;
  nextScheme: Scheme;
  toggleTheme: () => void;
  settings: () => void;
  // Once Clover is connected to one.
  account?: {
    login: string;
    picture: React.ReactNode;
    open: (e: React.MouseEvent) => void;
  };
};

export function NavigationRail(p: Props) {
  const textOnly = useContext(TextOnly);
  const [width, setWidth] = useState(() => (p.narrow ? 0 : savedWidth()));
  const [drag, setDrag] = useState<{
    id: number;
    offset: number;
    width: number;
    base: number;
  }>();
  // True while the bar narrows, so its labels can fade instead of vanishing.
  const [collapsing, setCollapsing] = useState(false);
  useEffect(() => {
    if (!collapsing) return;
    // A little longer than the width transition in motion.css.
    const timer = setTimeout(() => setCollapsing(false), motionTime() + 20);
    return () => clearTimeout(timer);
  }, [collapsing]);
  const rail = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const overlay = p.narrow && width > 0;
  useEffect(() => {
    if (!overlay) return;
    function hide() {
      easeWidth(body.current!);
      setCollapsing(motionAllowed());
      setWidth(0);
    }
    function outside(e: PointerEvent) {
      if (!rail.current?.contains(e.target as Node)) hide();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") hide();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [overlay]);

  const size = drag?.width ?? width;
  const labels = size >= revealAt;
  // Dragging uncovers the titles gradually. The text-only view swaps short
  // captions for full titles instead, so it changes at one point.
  const revealed = drag
    ? Math.max(0, Math.min(1, (size - drag.base) / (revealAt - drag.base)))
    : +labels;
  const expanded = textOnly ? labels : revealed > 0 || collapsing;

  function resizeTo(next: number) {
    easeWidth(body.current!);
    setCollapsing(!next && expanded && motionAllowed());
    setWidth(next);
  }

  function commit(value: number) {
    const next = snap(value);
    resizeTo(next);
    if (!p.narrow) {
      try {
        localStorage.setItem(storageKey, String(next));
      } catch {
        // Keep resizing available when browser storage is disabled.
      }
    }
  }

  function item(
    label: string,
    icon: React.ReactNode,
    caption: string,
    action: (e: React.MouseEvent) => void,
    active?: boolean,
    title = label,
    // Where the guided tour finds it, in every language.
    place?: string,
  ) {
    return (
      <IconButton
        key={label}
        label={label}
        textLabel={labels ? label : caption}
        className={active ? "on" : ""}
        aria-pressed={active}
        title={title}
        data-place={place}
        onClick={(e) => {
          if (overlay) resizeTo(0);
          action(e);
        }}
      >
        {icon}
        {expanded && <span>{title}</span>}
      </IconButton>
    );
  }

  return (
    <nav ref={rail} className="rail" aria-label={t("Workspace navigation")}>
      <div
        ref={body}
        className="rail-body"
        style={
          {
            width: size ? rem(size) : undefined,
            "--revealed": revealed,
          } as React.CSSProperties
        }
        data-expanded={expanded || undefined}
        data-dragging={drag ? "" : undefined}
      >
        <div className="rail-items" id="rail-items">
          {panels.map(([name, Icon]) =>
            item(
              t(name),
              <Icon />,
              t(captions[name]),
              () => p.select(name),
              p.side === name,
              t(name),
              name,
            ),
          )}
          <span className="fill" />
          {item(t("Shortcuts"), <Keyboard />, t("Shortcuts"), p.shortcuts)}
          {item(
            t("Toggle theme"),
            p.nextScheme === "light" ? <Sun /> : <Moon />,
            t("Theme"),
            p.toggleTheme,
          )}
          {p.account &&
            item(
              t("GitHub account"),
              p.account.picture,
              t("Account"),
              p.account.open,
              undefined,
              p.account.login,
            )}
          {item(
            t("Settings"),
            <Settings />,
            t("Settings"),
            p.settings,
            undefined,
            t("Settings"),
            "Settings",
          )}
        </div>
        <div
          className="rail-size"
          role="separator"
          tabIndex={0}
          aria-label={t("Resize navigation bar")}
          aria-controls="rail-items"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={expandedWidth}
          aria-valuenow={size}
          aria-valuetext={
            labels
              ? textOnly
                ? t("Labels")
                : t("Icons and labels")
              : textOnly
                ? t("Short labels")
                : t("Icons only")
          }
          title={t("Drag to resize navigation · Double-click to toggle labels")}
          onDoubleClick={() => commit(width ? 0 : expandedWidth)}
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey || drag) return;
            switch (arrowDirection(e.key) ?? e.key) {
              case "Home":
              case "backward":
                commit(0);
                break;
              case "End":
              case "forward":
                commit(expandedWidth);
                break;
              case "Enter":
                commit(width ? 0 : expandedWidth);
                break;
              default:
                return;
            }
            e.preventDefault();
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary || drag) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            const scale = interfaceScale();
            const start = body.current!.offsetWidth / scale;
            setDrag({
              id: e.pointerId,
              offset: start - forward(e.clientX) / scale,
              width: start,
              base:
                parseFloat(getComputedStyle(body.current!).minWidth) / scale,
            });
          }}
          onPointerMove={(e) => {
            if (drag?.id !== e.pointerId) return;
            setDrag({
              ...drag,
              width: Math.max(
                0,
                Math.min(
                  expandedWidth,
                  Math.round(
                    forward(e.clientX) / interfaceScale() + drag.offset,
                  ),
                ),
              ),
            });
          }}
          onPointerUp={(e) => {
            if (drag?.id !== e.pointerId) return;
            commit(forward(e.clientX) / interfaceScale() + drag.offset);
            setDrag(undefined);
          }}
          onLostPointerCapture={(e) => {
            if (drag?.id === e.pointerId) setDrag(undefined);
          }}
        />
      </div>
    </nav>
  );
}
