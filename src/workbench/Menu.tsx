import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import type { EditorView } from "@codemirror/view";
import { comingSoon } from "../model";
import { popGlass } from "../ui/liquidGlass/liquidGlass";
import { forward, isReversed } from "../ui/direction";
import { interfaceScale } from "../ui/scale";
import type { ZoomChange } from "../zoom";
import { ZoomControl } from "./ZoomControl";
import type { Action } from "./types";
import "./zoom.css";
import { keyHint } from "../ui/common";
import { t } from "../i18n/translate";

type OpenMenu = {
  id: string;
  items: Action[];
  left: number;
  top: number;
  // The zoom and compact view when it opened.
  zoom: number;
  compact: boolean;
  // Set for the code menu, which returns focus to its editor.
  view?: EditorView;
};

// As wide as .popover in chrome.css.
const menuWidth = 246;

export function useMenu(zoom: number, compact: boolean) {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  function openMenu(
    id: string,
    items: Action[],
    x: number,
    y: number,
    view?: EditorView,
  ) {
    const scale = interfaceScale(),
      // Own content is about as tall as three buttons.
      rows = items.reduce((sum, { content }) => sum + (content ? 3 : 1), 0),
      height = (48 + rows * 35) * scale;
    // A menu grows from `x` in the reading direction.
    const start = isReversed() ? x - menuWidth * scale : x;
    const left = Math.max(6, Math.min(innerWidth - 258 * scale, start)),
      top = Math.max(6, Math.min(innerHeight - height, y));
    setMenu({ id, items, left, top, zoom, compact, view });
  }
  // At the side of `box` that faces the middle of the window.
  function menuBeside(id: string, items: Action[], box: DOMRect, y = box.top) {
    const scale = interfaceScale(),
      atRight = box.left > innerWidth / 2,
      left = atRight
        ? box.left - (menuWidth + 8) * scale
        : box.right + 8 * scale;
    openMenu(id, items, isReversed() ? left + menuWidth * scale : left, y);
  }
  function menuAt(id: string, items: Action[], e: MouseEvent, right = false) {
    const b = e.currentTarget.getBoundingClientRect();
    const [start, end] = isReversed() ? [b.right, b.left] : [b.left, b.right];
    openMenu(
      id,
      items,
      right ? end - forward(menuWidth * interfaceScale()) : start,
      b.bottom + 6,
    );
  }
  return { menu, openMenu, menuAt, menuBeside, closeMenu: () => setMenu(null) };
}
export type MenuAt = ReturnType<typeof useMenu>["menuAt"];

export function Menu({
  menu,
  items,
  zoom,
  changeZoom,
  close,
  onDismiss,
  beforeAction,
}: {
  menu: OpenMenu;
  // Up to date, unlike the ones in `menu`, which show the state when it opened.
  items: Action[];
  zoom: number;
  changeZoom: (change: ZoomChange) => void;
  close: () => void;
  onDismiss: () => void;
  beforeAction: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => popGlass(ref.current), []);
  useLayoutEffect(() => {
    if (menu.view)
      ref.current?.querySelector<HTMLButtonElement>("button:enabled")?.focus();
  }, [menu]);
  // Zoom and compact view resize everything behind the menu. Keep the menu
  // itself still, so the button stays under the pointer for the next click.
  const ratio = menu.zoom / zoom;
  const keepSize: CSSProperties | undefined =
    ratio === 1
      ? undefined
      : {
          scale: String(ratio),
          transformOrigin: "0 0",
          maxHeight: `${90 / ratio}vh`,
        };
  return (
    <>
      <div
        className="curtain"
        onPointerDown={() => {
          // This overlay disappears before the click event fires.
          onDismiss();
          close();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          close();
        }}
      />
      <div
        className={
          menu.id === "doc" || menu.id === "explorer"
            ? "popover app-menu file-menu"
            : "popover app-menu"
        }
        ref={ref}
        data-compact={menu.compact || undefined}
        role="menu"
        aria-label={menu.view ? t("Code actions") : undefined}
        onKeyDown={(e) => {
          if (!menu.view) return;
          if (e.key === "Tab") {
            e.preventDefault();
            close();
            menu.view.focus();
            return;
          }
          if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
          e.preventDefault();
          const enabled = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>(
              "button:enabled",
            ),
          );
          const i = enabled.indexOf(e.target as HTMLButtonElement);
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? enabled.length - 1
                : (i + (e.key === "ArrowDown" ? 1 : -1) + enabled.length) %
                  enabled.length;
          enabled[next]?.focus();
        }}
        style={{ top: menu.top, left: menu.left, ...keepSize }}
      >
        {items.map((item) =>
          item.zoomRow ? (
            <ZoomControl key={item.label} zoom={zoom} change={changeZoom} />
          ) : item.content ? (
            <Fragment key={item.label}>{item.content}</Fragment>
          ) : (
            <button
              role={
                item.checked === undefined ? "menuitem" : "menuitemcheckbox"
              }
              aria-checked={item.checked}
              disabled={item.disabled}
              className={
                item.comingSoon
                  ? "pending-standard"
                  : item.divider
                    ? "menu-divider"
                    : undefined
              }
              aria-label={item.year ? item.label : undefined}
              aria-describedby={item.comingSoon ? "standard-hint" : undefined}
              aria-description={
                item.year
                  ? t("Published in {year}", { year: item.year })
                  : undefined
              }
              key={item.label}
              onClick={() => {
                if (item.keepOpen) return item.do();
                beforeAction();
                menu.view?.focus();
                close();
                item.do();
              }}
            >
              {item.icon}
              {item.label}
              {item.comingSoon && (
                <span className="standard-status">{t("Coming soon")}</span>
              )}
              <span className="fill" />
              {item.year && (
                <span
                  className="standard-year"
                  title={t("ISO publication year")}
                >
                  {item.year}
                </span>
              )}
              {item.checked !== undefined && (
                <span className="view-state" aria-hidden="true">
                  {item.checked ? t("On") : t("Off")}
                </span>
              )}
              {item.key && keyHint(item.key)}
            </button>
          ),
        )}
        {items.some((item) => item.comingSoon) && (
          <span id="standard-hint" role="tooltip">
            {t(comingSoon)}
          </span>
        )}
      </div>
    </>
  );
}
