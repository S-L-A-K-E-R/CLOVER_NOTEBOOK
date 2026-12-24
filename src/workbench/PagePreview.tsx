import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { pageHtml } from "../print/draw";
import { sheetStyles, type Print } from "../print/output";
import { formatNumber, t } from "../i18n/translate";

// Pages around the visible ones that are ready too, in pixels.
const spare = 600;
const gap = 18;

/** The pages exactly as they come out. Only the ones near the screen exist. */
export function PagePreview({ print, label }: { print: Print; label: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot>();
  const [view, setView] = useState({ top: 0, width: 0, height: 0 });
  useLayoutEffect(() => {
    // The styles of the pages must not mix with those of Clover.
    setRoot(
      host.current!.shadowRoot ?? host.current!.attachShadow({ mode: "open" }),
    );
    const node = scroller.current!;
    const look = () =>
      setView({
        top: node.scrollTop,
        width: node.clientWidth,
        height: node.clientHeight,
      });
    const observer = new ResizeObserver(look);
    observer.observe(node);
    node.addEventListener("scroll", look, { passive: true });
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", look);
    };
  }, []);

  const { pages, layout } = print.plan;
  // Points as CSS pixels, then as much as fits beside the scroll bar.
  const paperWidth = (layout.width * 4) / 3;
  const scale = Math.min(1.25, Math.max(0, view.width - 2 * gap) / paperWidth);
  const { tops, total } = useMemo(() => {
    const tops: number[] = [];
    let total = gap;
    for (const page of pages) {
      tops.push(total);
      total += ((page.height * 4) / 3) * scale + gap;
    }
    return { tops, total };
  }, [pages, scale]);
  const styles = useMemo(
    () => sheetStyles(print),
    [print.font, print.ligatures],
  );

  const shown: ReactNode[] = [];
  let current = 0;
  if (scale)
    tops.forEach((top, i) => {
      const bottom = tops[i + 1] ?? total;
      if (top <= view.top + view.height / 2) current = i;
      if (bottom < view.top - spare || top > view.top + view.height + spare)
        return;
      shown.push(
        <Sheet
          key={i}
          html={pageHtml(print.plan, i, print.titles)}
          style={{
            position: "absolute",
            top,
            left: Math.max(gap, (view.width - paperWidth * scale) / 2),
            transformOrigin: "0 0",
            transform: `scale(${scale})`,
            boxShadow: "0 2px 14px #0005",
          }}
        />,
      );
    });
  return (
    <div className="page-preview">
      <div
        ref={scroller}
        className="page-scroller"
        role="region"
        aria-label={label}
        tabIndex={0}
      >
        <div ref={host} style={{ position: "relative", height: total }} inert />
        {root &&
          createPortal(
            <>
              <style>{styles}</style>
              {shown}
            </>,
            root,
          )}
      </div>
      <output dir="auto">
        {t("Page {page} of {pages}", {
          page: formatNumber(current + 1),
          pages: formatNumber(pages.length),
        })}
      </output>
    </div>
  );
}

function Sheet({ html, style }: { html: string; style: React.CSSProperties }) {
  const content = useMemo(() => ({ __html: html }), [html]);
  return <div style={style} dangerouslySetInnerHTML={content} />;
}
