import { useContext, useEffect, useRef, useState } from "react";
import {
  Blocks,
  Boxes,
  Eye,
  Files,
  History,
  Keyboard,
  ListTodo,
  Moon,
  Palette,
  Search,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { IconButton, TextOnly } from "./common";
import { interfaceScale, rem } from "./scale";
import type { ThemeId } from "../theme";
import type { Side } from "./Sidebar";

// The theme button shows the theme it switches to.
const themeIcons: Record<ThemeId, LucideIcon> = {
  light: Sun,
  dark: Moon,
  monokai: Palette,
};

const panels: [Side, LucideIcon][] = [
  ["Explorer", Files],
  ["Search", Search],
  ["Libraries", Boxes],
  ["History", History],
  ["Extensions", Blocks],
  ["TODO Explorer", ListTodo],
  ["Variables", Eye],
];

const captions: Record<Side, string> = {
  Explorer: "Files",
  Search: "Search",
  Libraries: "Libs",
  History: "History",
  Extensions: "Add-ons",
  "TODO Explorer": "TODO",
  Variables: "Vars",
};

// Widths here are design sizes. The interface scale is applied on display.
const storageKey = "clover.railWidth";
const revealAt = 115;
// Just wide enough for the longest title, "TODO Explorer".
const minExpanded = 165;
const maxWidth = 264;

// Zero lets CSS choose the compact width for the current breakpoint.
function snap(width: number) {
  return Number.isFinite(width) && width >= revealAt
    ? Math.max(minExpanded, Math.min(maxWidth, Math.round(width)))
    : 0;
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
  nextTheme: ThemeId;
  toggleTheme: () => void;
  settings: () => void;
};

export function NavigationRail(p: Props) {
  const textOnly = useContext(TextOnly);
  const [width, setWidth] = useState(() => (p.narrow ? 0 : savedWidth()));
  const [drag, setDrag] = useState<{
    id: number;
    offset: number;
    width: number;
  }>();
  const rail = useRef<HTMLElement>(null);
  const overlay = p.narrow && width > 0;
  useEffect(() => {
    if (!overlay) return;
    function outside(e: PointerEvent) {
      if (!rail.current?.contains(e.target as Node)) setWidth(0);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setWidth(0);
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

  function commit(value: number) {
    const next = snap(value);
    setWidth(next);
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
    Icon: LucideIcon,
    caption: string,
    action: () => void,
    active?: boolean,
  ) {
    return (
      <IconButton
        key={label}
        label={label}
        textLabel={labels ? label : caption}
        className={active ? "on" : ""}
        aria-pressed={active}
        onClick={() => {
          if (p.narrow) setWidth(0);
          action();
        }}
      >
        <Icon />
        {labels && <span>{label}</span>}
      </IconButton>
    );
  }

  return (
    <nav ref={rail} className="rail" aria-label="Workspace navigation">
      <div
        className="rail-body"
        style={{ width: size ? rem(size) : undefined }}
        data-expanded={labels || undefined}
      >
        <div className="rail-items" id="rail-items">
          {panels.map(([name, Icon]) =>
            item(
              name,
              Icon,
              captions[name],
              () => p.select(name),
              p.side === name,
            ),
          )}
          <span className="fill" />
          {item("Shortcuts", Keyboard, "Shortcuts", p.shortcuts)}
          {item(
            "Toggle theme",
            themeIcons[p.nextTheme],
            "Theme",
            p.toggleTheme,
          )}
          {item("Settings", Settings, "Settings", p.settings)}
        </div>
        <div
          className="rail-size"
          role="separator"
          tabIndex={0}
          aria-label="Resize navigation bar"
          aria-controls="rail-items"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={maxWidth}
          aria-valuenow={size}
          aria-valuetext={
            labels
              ? `${textOnly ? "Labels" : "Icons and labels"}, ${size} pixels`
              : textOnly
                ? "Short labels"
                : "Icons only"
          }
          title="Drag to resize navigation · Double-click to toggle labels"
          onDoubleClick={() => commit(width ? 0 : minExpanded)}
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey || drag) return;
            switch (e.key) {
              case "Home":
                commit(0);
                break;
              case "End":
                commit(maxWidth);
                break;
              case "ArrowRight":
                commit(width ? width + 10 : minExpanded);
                break;
              case "ArrowLeft":
                commit(
                  width <= minExpanded ? 0 : Math.max(minExpanded, width - 10),
                );
                break;
              case "Enter":
                commit(width ? 0 : minExpanded);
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
            const start = e.currentTarget.parentElement!.offsetWidth / scale;
            setDrag({
              id: e.pointerId,
              offset: start - e.clientX / scale,
              width: start,
            });
          }}
          onPointerMove={(e) => {
            if (drag?.id !== e.pointerId) return;
            setDrag({
              ...drag,
              width: Math.max(
                0,
                Math.min(
                  maxWidth,
                  Math.round(e.clientX / interfaceScale() + drag.offset),
                ),
              ),
            });
          }}
          onPointerUp={(e) => {
            if (drag?.id !== e.pointerId) return;
            commit(e.clientX / interfaceScale() + drag.offset);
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
