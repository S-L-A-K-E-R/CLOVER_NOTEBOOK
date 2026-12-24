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
import { isReversed } from "../ui/direction";
import { interfaceScale } from "../ui/scale";
import type { View } from "../ui/childWindow";
import type { ZoomChange } from "../zoom";
import { ZoomControl } from "./ZoomControl";
import type { Action } from "./types";
import "./zoom.css";
import { keyHint } from "../ui/common";
import { t } from "../i18n/translate";

type OpenMenu = {
  id: string;
  items: Action[];
  x: number;
  // Where it grows to.
  side: "left" | "right";
  top: number;
  // The zoom and compact view when it opened.
  zoom: number;
  compact: boolean;
  // The window it is in. The terminal can be in one of its own.
  page: View;
  // Set for the code menu, which returns focus to its editor.
  view?: EditorView;
};

export function useMenu(zoom: number, compact: boolean) {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  // The menu starts at `x` and grows in the reading direction, or to `side`.
  function openMenu(
    id: string,
    items: Action[],
    x: number,
    y: number,
    {
      view,
      side = isReversed() ? "left" : "right",
      page = window,
    }: { view?: EditorView; side?: "left" | "right"; page?: View } = {},
  ) {
    const scale = interfaceScale(),
      // Own content is about as tall as three buttons.
      rows = items.reduce((sum, { content }) => sum + (content ? 3 : 1), 0),
      height = (48 + rows * 35) * scale;
    const top = Math.max(6, Math.min(page.innerHeight - height, y));
    setMenu({ id, items, x, side, top, zoom, compact, page, view });
  }
  // At the side of `box` that faces the middle of the window.
  function menuBeside(id: string, items: Action[], box: DOMRect, y = box.top) {
    const gap = 8 * interfaceScale();
    if (box.left > innerWidth / 2)
      openMenu(id, items, box.left - gap, y, { side: "left" });
    else openMenu(id, items, box.right + gap, y, { side: "right" });
  }
  function menuAt(id: string, items: Action[], e: MouseEvent, atEnd = false) {
    const box = e.currentTarget.getBoundingClientRect();
    const side = isReversed() === atEnd ? "right" : "left";
    openMenu(
      id,
      items,
      side === "right" ? box.left : box.right,
      box.bottom + 6,
      { side },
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
  // Texts are longer in some languages, so the width is only known now.
  useLayoutEffect(() => {
    const node = ref.current!;
    const left = menu.side === "left" ? menu.x - node.offsetWidth : menu.x;
    const last =
      menu.page.innerWidth - node.offsetWidth - 12 * interfaceScale();
    node.style.left = `${Math.max(6, Math.min(last, left))}px`;
  }, [menu]);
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
        style={{ top: menu.top, ...keepSize }}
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
