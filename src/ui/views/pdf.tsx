import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileLock2,
  FileX2,
  LoaderCircle,
  MoveHorizontal,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { fileBytes } from "../../contents";
import type { Doc } from "../../model";
import { basename } from "../../paths";
import type { PdfFile, PdfLink, PdfProblem, Place } from "../../pdf/document";
import {
  currentPage,
  larger,
  layoutPages,
  maximumScale,
  pageAt,
  smaller,
  smallestScale,
  widthScale,
  type Size,
} from "../../pdf/layout";
import {
  findInPage,
  matchPoints,
  queryPattern,
  type Match,
} from "../../pdf/search";
import { IconButton } from "../common";
import type { FileViewProps, FileViewType } from "../fileViews";
import { interfaceScale } from "../scale";
import "./pdf.css";
import { msg, t } from "../../i18n/translate";
import { useCurrentLanguage } from "../../i18n/useLanguage";

// "auto" fills the width too, but not beyond a size that is easy to read.
type Zoom = number | "auto" | "width";
const easyToRead = 1.25;
// Zooming with the wheel changes the size many times a second.
const settleTime = 120;
// Skips the pages that only pass by while the user scrolls far.
const passingTime = 40;
const mostMatches = 5000;

// The place that stays where it is on screen when pages change size: a point of
// a page, and where that point is in the visible part.
type Anchor = { page: number; y: number; at: number; x: number; atX: number };

// Where each file was left, for coming back to its tab.
const left = new Map<string, { zoom: Zoom; anchor: Anchor }>();

// Marks matches without changing the text. Browsers without this feature still
// scroll to each match.
const marks =
  typeof Highlight === "undefined"
    ? undefined
    : { found: new Highlight(), current: new Highlight() };
if (marks) {
  marks.current.priority = 1;
  CSS.highlights.set("pdf-match", marks.found);
  CSS.highlights.set("pdf-current-match", marks.current);
}

function markMatch(
  pieces: HTMLElement[],
  text: Awaited<ReturnType<PdfFile["text"]>>,
  match: Match,
) {
  const [start, end] = matchPoints(text, match);
  const from = pieces[start.piece]?.firstChild;
  const to = pieces[end.piece]?.firstChild;
  if (!from || !to) return;
  const range = document.createRange();
  range.setStart(from, start.offset);
  range.setEnd(to, end.offset);
  return range;
}

const Page = memo(function Page({
  pdf,
  index,
  top,
  width,
  height,
  pixelRatio,
  matches,
  current,
  follow,
}: {
  pdf: PdfFile;
  index: number;
  top: number;
  width: number;
  height: number;
  pixelRatio: number;
  matches?: Match[];
  current?: Match;
  follow: (target: unknown) => void;
}) {
  useCurrentLanguage();
  const paper = useRef<HTMLDivElement>(null);
  const textBox = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"drawing" | "drawn" | "failed">("drawing");
  const [pieces, setPieces] = useState<HTMLElement[]>();
  const [links, setLinks] = useState<PdfLink[]>([]);
  const [textScale, setTextScale] = useState(1);

  // The last drawing stays, stretched, until the one in the new size is ready.
  useEffect(() => {
    let drawing: ReturnType<PdfFile["draw"]> | undefined;
    let stopped = false;
    const timer = setTimeout(
      () => {
        drawing = pdf.draw(index, width, pixelRatio);
        drawing.canvas.then(
          (canvas) => {
            if (stopped || !canvas) return;
            paper.current!.replaceChildren(canvas);
            setState("drawn");
          },
          () => {
            if (!stopped) setState("failed");
          },
        );
      },
      paper.current!.firstChild ? settleTime : passingTime,
    );
    return () => {
      stopped = true;
      clearTimeout(timer);
      drawing?.cancel();
    };
  }, [pdf, index, width, pixelRatio]);

  useEffect(() => {
    let stopped = false;
    // A page is still worth showing when its text or links are damaged.
    const ignore = () => {};
    const timer = setTimeout(() => {
      const box = textBox.current!;
      pdf.addText(index, box).then((added) => {
        if (stopped) return;
        // Below everything, to catch a selection that is dragged past the text.
        const end = document.createElement("div");
        end.className = "pdf-text-end";
        box.append(end);
        setPieces(added);
      }, ignore);
      pdf.links(index).then((found) => !stopped && setLinks(found), ignore);
    }, passingTime);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [pdf, index]);

  useEffect(() => {
    let stopped = false;
    pdf.textScale(index, width).then(
      (scale) => !stopped && setTextScale(scale),
      () => {},
    );
    return () => {
      stopped = true;
    };
  }, [pdf, index, width]);

  useEffect(() => {
    if (!pieces || !matches || !marks) return;
    let stopped = false;
    const ranges: Range[] = [];
    void pdf.text(index).then((text) => {
      if (stopped) return;
      for (const match of matches) {
        const range = markMatch(pieces, text, match);
        if (!range) continue;
        ranges.push(range);
        (match === current ? marks.current : marks.found).add(range);
      }
    });
    return () => {
      stopped = true;
      for (const range of ranges) {
        marks.found.delete(range);
        marks.current.delete(range);
      }
    };
  }, [pdf, index, pieces, matches, current]);

  return (
    <div
      className="pdf-page"
      role="group"
      aria-label={t("Page {number}", { number: index + 1 })}
      aria-busy={state === "drawing"}
      style={{ top, width, height, marginLeft: -width / 2 }}
    >
      {state !== "drawn" && (
        <p className="pdf-page-note">
          {state === "failed"
            ? t("Clover could not draw this page.")
            : t("Page {number}", { number: index + 1 })}
        </p>
      )}
      <div ref={paper} className="pdf-paper" />
      <div
        ref={textBox}
        className="pdf-text"
        style={{ "--total-scale-factor": textScale } as React.CSSProperties}
        onPointerDown={({ currentTarget }) => {
          currentTarget.dataset.selecting = "";
          const done = () => {
            delete currentTarget.dataset.selecting;
            removeEventListener("pointerup", done);
            removeEventListener("pointercancel", done);
          };
          addEventListener("pointerup", done);
          addEventListener("pointercancel", done);
        }}
      />
      {links.map(({ url, target, ...box }, i) => {
        const style = Object.fromEntries(
          Object.entries(box).map(([side, part]) => [side, `${part * 100}%`]),
        );
        return url ? (
          <a
            key={i}
            className="pdf-link"
            style={style}
            href={url}
            title={url}
            aria-label={url}
            target="_blank"
            rel="noopener noreferrer"
          />
        ) : (
          <button
            key={i}
            className="pdf-link"
            style={style}
            aria-label={t("Go to the linked page")}
            onClick={() => follow(target)}
          />
        );
      })}
    </div>
  );
});

type Found = { pages: Map<number, Match[]>; list: Match[]; done: boolean };
const nothing: Found = { pages: new Map(), list: [], done: true };

// Searches page by page and shows what it has so far.
function useSearch(pdf: PdfFile, query: string) {
  const [found, setFound] = useState(nothing);
  useEffect(() => {
    const pattern = queryPattern(query);
    setFound(nothing);
    if (!pattern) return;
    let stopped = false;
    async function search(pattern: RegExp) {
      const pages = new Map<number, Match[]>();
      const list: Match[] = [];
      let hasText = false;
      let shown = performance.now();
      const show = (done: boolean) =>
        setFound({ pages: new Map(pages), list: [...list], done });
      for (let page = 0; page < pdf.pageCount; page++) {
        // A damaged page has no text to find. The others still do.
        const text = await pdf.text(page).catch(() => undefined);
        if (stopped) return;
        if (!text) continue;
        hasText ||= !!text.text.trim();
        const matches = findInPage(text, pattern, page);
        if (matches.length) {
          pages.set(page, matches);
          for (const match of matches) list.push(match);
        }
        if (list.length >= mostMatches) break;
        if (performance.now() - shown > 200) {
          show(false);
          shown = performance.now();
        }
      }
      show(true);
      setHasText(hasText);
    }
    const timer = setTimeout(() => void search(pattern), 150);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [pdf, query]);
  // Pages that were scanned are only pictures.
  const [hasText, setHasText] = useState(true);
  return { found, hasText };
}

function Viewer({
  file,
  pdf,
  tools,
  download,
}: Pick<FileViewProps, "file" | "tools" | "download"> & { pdf: PdfFile }) {
  const box = useRef<HTMLDivElement>(null);
  const findField = useRef<HTMLInputElement>(null);
  const before = left.get(file.id);
  const [zoom, setZoom] = useState<Zoom>(before?.zoom ?? "auto");
  const anchor = useRef<Anchor>(
    before?.anchor ?? { page: 0, y: 0, at: 0, x: 0, atX: 0.5 },
  );
  const [view, setView] = useState({ width: 0, height: 0, pixelRatio: 1 });
  // Until every page was measured, the others count as large as the first.
  const [sizes, setSizes] = useState<Size[]>(() =>
    Array(pdf.pageCount).fill(pdf.firstSize),
  );
  const [shown, setShown] = useState({ first: 0, last: 0, current: 0 });
  const [pageText, setPageText] = useState<string>();
  const [query, setQuery] = useState("");
  const { found, hasText } = useSearch(pdf, query);
  const [current, setCurrent] = useState<Match>();

  useEffect(() => {
    let stopped = false;
    async function measure() {
      const measured = [...sizes];
      let changed = false;
      for (let page = 1; page < pdf.pageCount && !stopped; page++) {
        const size = await pdf.size(page).catch(() => pdf.firstSize);
        if (
          size.width !== measured[page].width ||
          size.height !== measured[page].height
        ) {
          measured[page] = size;
          changed = true;
        }
      }
      if (changed && !stopped) setSizes(measured);
    }
    void measure();
    return () => {
      stopped = true;
    };
  }, [pdf]);

  useLayoutEffect(() => {
    const area = box.current!;
    const measure = () =>
      setView({
        width: area.clientWidth,
        height: area.clientHeight,
        pixelRatio: devicePixelRatio,
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  const most = useMemo(() => maximumScale(sizes), [sizes]);
  const fitted = Math.min(most, widthScale(sizes, view.width));
  const scale =
    zoom === "auto"
      ? Math.min(fitted, easyToRead * interfaceScale())
      : zoom === "width"
        ? fitted
        : Math.min(most, zoom);
  const layout = useMemo(
    () => layoutPages(sizes, scale, view.pixelRatio),
    [sizes, scale, view.pixelRatio],
  );
  const contentWidth = Math.max(layout.width, view.width);
  const position = useRef({ layout, scale, contentWidth });
  position.current = { layout, scale, contentWidth };

  // Remembers the point of the pages at a place on screen, by default the top.
  const holdAt = useCallback((at = 0, atX = box.current!.clientWidth / 2) => {
    const area = box.current!;
    const { layout, scale, contentWidth } = position.current;
    const y = area.scrollTop + at;
    const page = pageAt(layout, y);
    anchor.current = {
      page,
      y: (y - layout.pages[page].top) / layout.pages[page].height,
      at,
      x: (area.scrollLeft + atX - contentWidth / 2) / scale,
      atX: atX / area.clientWidth,
    };
  }, []);
  const update = useCallback(() => {
    const area = box.current!;
    const { layout } = position.current;
    const { scrollTop, clientHeight } = area;
    // One more screen above and below is ready before it is needed.
    const next = {
      first: pageAt(layout, scrollTop - clientHeight),
      last: pageAt(layout, scrollTop + 2 * clientHeight),
      current: currentPage(layout, scrollTop, clientHeight),
    };
    setShown((old) =>
      old.first === next.first &&
      old.last === next.last &&
      old.current === next.current
        ? old
        : next,
    );
  }, []);

  // Keep the anchor in its place when the pages or the window change size.
  useLayoutEffect(() => {
    if (!view.width) return;
    const area = box.current!;
    const { page, y, at, x, atX } = anchor.current;
    const { top, height } = layout.pages[Math.min(page, pdf.pageCount - 1)];
    area.scrollTop = top + y * height - at;
    area.scrollLeft = contentWidth / 2 + x * scale - atX * view.width;
    update();
  }, [layout, view]);
  useEffect(() => {
    left.set(file.id, { zoom, anchor: anchor.current });
    return () => void left.set(file.id, { zoom, anchor: anchor.current });
  }, [file.id, zoom]);

  function zoomTo(next: Zoom) {
    holdAt();
    setZoom(next);
  }
  // Ctrl and the wheel, or two fingers on a touchpad. React listens passively,
  // which would let the browser zoom the whole page as well.
  useEffect(() => {
    const area = box.current!;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { left, top } = area.getBoundingClientRect();
      holdAt(e.clientY - top, e.clientX - left);
      // Some mice report lines instead of pixels.
      const distance = e.deltaMode ? e.deltaY * 33 : e.deltaY;
      const step = Math.max(-100, Math.min(100, distance));
      setZoom(
        Math.min(
          most,
          Math.max(
            smallestScale,
            position.current.scale * Math.exp(-step / 400),
          ),
        ),
      );
    };
    area.addEventListener("wheel", onWheel, { passive: false });
    return () => area.removeEventListener("wheel", onWheel);
  }, [most]);

  const goTo = useCallback(({ page, y }: Place) => {
    const { top, height } = position.current.layout.pages[page];
    box.current!.scrollTop = top + y * height - (y ? 0 : 6);
  }, []);
  const follow = useCallback(
    (target: unknown) =>
      void pdf.place(target).then(
        (place) => place && goTo(place),
        () => {},
      ),
    [pdf],
  );

  async function select(match: Match) {
    setCurrent(match);
    const text = await pdf.text(match.page);
    const [{ piece }] = matchPoints(text, match);
    const y = await pdf.height(match.page, piece);
    const area = box.current;
    if (!area) return;
    const { top, height } = position.current.layout.pages[match.page];
    const target = top + y * height;
    const margin = area.clientHeight / 8;
    if (
      target < area.scrollTop + margin ||
      target > area.scrollTop + area.clientHeight - margin
    )
      area.scrollTop = target - area.clientHeight / 3;
  }
  const number = current ? found.list.indexOf(current) : -1;
  function step(by: 1 | -1) {
    const { list } = found;
    if (!list.length) return findField.current?.focus();
    void select(list[(number + by + list.length) % list.length]);
  }
  // Start with the first match from the page on screen.
  useEffect(() => {
    if (found === nothing) setCurrent(undefined);
    else if (!current && found.list.length) {
      const next = found.list.find(({ page }) => page >= shown.current);
      if (next ?? found.done) void select(next ?? found.list[0]);
    }
  }, [found]);

  function submitPage(e?: FormEvent) {
    e?.preventDefault();
    const page = Math.round(Number(pageText));
    if (pageText?.trim() && page >= 1)
      goTo({ page: Math.min(page, pdf.pageCount) - 1, y: 0 });
    setPageText(undefined);
  }
  // The browser would only search the pages that are drawn. Other parts of
  // Clover, such as the terminal, keep the shortcut to themselves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (e.key.toLowerCase() !== "f" || e.defaultPrevented) return;
      const target = e.target as Element;
      if (target !== document.body && !target.closest(".file-contents")) return;
      e.preventDefault();
      findField.current?.focus();
      findField.current?.select();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const up = larger(scale, most);
  const down = smaller(scale);
  const total = found.list.length;
  const count =
    total >= mostMatches
      ? `${mostMatches}+`
      : `${total}${found.done ? "" : "…"}`;
  const result = !query.trim()
    ? ""
    : total
      ? `${number + 1} of ${count}`
      : found === nothing || !found.done
        ? t("Searching…")
        : hasText
          ? t("No match")
          : t("No text, only pictures");
  const pages = [];
  for (let i = shown.first; i <= Math.min(shown.last, pdf.pageCount - 1); i++)
    pages.push(
      <Page
        key={i}
        pdf={pdf}
        index={i}
        {...layout.pages[i]}
        pixelRatio={view.pixelRatio}
        matches={found.pages.get(i)}
        current={current?.page === i ? current : undefined}
        follow={follow}
      />,
    );

  const toolbar = (
    <div className="pdf-tools">
      <form className="pdf-page-number" onSubmit={submitPage}>
        <input
          aria-label={t("Page")}
          title={t("Go to page")}
          inputMode="numeric"
          style={{ width: `calc(${`${pdf.pageCount}`.length}ch + 2.5rem)` }}
          value={pageText ?? shown.current + 1}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setPageText(e.target.value)}
          onBlur={() => setPageText(undefined)}
        />
        <span>{t("of {count}||pages", { count: pdf.pageCount })}</span>
      </form>
      <div className="pdf-zoom">
        <IconButton
          label={t("Zoom out")}
          disabled={!down}
          onClick={() => down && zoomTo(down)}
        >
          <ZoomOut />
        </IconButton>
        <button
          className="pdf-scale"
          aria-label={t("{percent}, show actual size", {
            percent: Math.round(scale * 100) + "%",
          })}
          title={t("Show actual size")}
          onClick={() => zoomTo(1)}
        >
          {Math.round(scale * 100)}%
        </button>
        <IconButton
          label={t("Zoom in")}
          disabled={!up}
          onClick={() => up && zoomTo(up)}
        >
          <ZoomIn />
        </IconButton>
        <IconButton
          label={t("Fit to width")}
          textLabel={t("Fit")}
          aria-pressed={zoom === "width"}
          onClick={() => zoomTo("width")}
        >
          <MoveHorizontal />
        </IconButton>
      </div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          step(1);
        }}
      >
        <input
          ref={findField}
          aria-label={t("Find in PDF")}
          title={t("Find (Ctrl+F)")}
          placeholder={t("Find text")}
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.stopPropagation();
              setQuery("");
            }
            if (e.key !== "Enter" || !e.shiftKey) return;
            e.preventDefault();
            step(-1);
          }}
        />
        <IconButton
          type="button"
          label={t("Previous match")}
          textLabel={t("Prev")}
          disabled={!total}
          onClick={() => step(-1)}
        >
          <ArrowUp />
        </IconButton>
        <IconButton
          label={t("Next match")}
          textLabel={t("Next")}
          disabled={!total}
        >
          <ArrowDown />
        </IconButton>
        <span className="pdf-result" role="status">
          {result}
        </span>
      </form>
      <IconButton label={t("Download")} onClick={download}>
        <Download />
      </IconButton>
    </div>
  );
  return (
    <>
      {tools && createPortal(toolbar, tools)}
      <section
        ref={box}
        className="pdf-view"
        aria-label={file.name}
        tabIndex={0}
        onScroll={() => {
          holdAt();
          update();
        }}
      >
        <div
          className="pdf-pages"
          style={{ width: contentWidth, height: layout.height }}
        >
          {view.width > 0 && pages}
        </div>
      </section>
    </>
  );
}

type Password = { answer: (password: string) => void; wrong: boolean };

function PdfView(props: FileViewProps) {
  const { file, download } = props;
  const [pdf, setPdf] = useState<PdfFile>();
  const [password, setPassword] = useState<Password>();
  const [problem, setProblem] = useState<PdfProblem | "offline">();

  useEffect(() => {
    let close: (() => void) | undefined;
    let stopped = false;
    async function open() {
      const reader = await import("../../pdf/document").catch(() => undefined);
      if (stopped) return;
      if (!reader) return setProblem("offline");
      const opened = reader.openPdf(fileBytes(file), (answer, wrong) => {
        if (!stopped) setPassword({ answer, wrong });
      });
      close = opened.close;
      try {
        const next = await opened.file;
        if (stopped) return;
        setPassword(undefined);
        setPdf(next);
      } catch (error) {
        if (!stopped) setProblem(reader.pdfProblem(error));
      }
    }
    void open();
    return () => {
      stopped = true;
      close?.();
      setPdf(undefined);
      setPassword(undefined);
      setProblem(undefined);
    };
  }, [file.id, file.bytes, file.source]);

  if (pdf) return <Viewer {...props} pdf={pdf} />;
  if (problem)
    return (
      <section className="file-view" aria-label={file.name}>
        <FileX2 />
        <h2>{t("Clover can’t show this PDF")}</h2>
        <p role="alert">
          {problem === "offline"
            ? t(
                "The PDF viewer could not be downloaded. Check your connection, then close the file and open it again.",
              )
            : problem === "damaged"
              ? t("The file is damaged or incomplete.")
              : t(
                  "Something went wrong while reading it. You can still download it and open it in another program.",
                )}
        </p>
        <button className="primary" onClick={download}>
          <Download />
          {t("Download")}
        </button>
      </section>
    );
  if (password)
    return (
      <section className="file-view" aria-label={file.name}>
        <FileLock2 />
        <h2>{t("{name} is protected", { name: basename(file.name) })}</h2>
        <form
          className="pdf-password"
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get("password");
            password.answer(String(value));
          }}
        >
          <input
            name="password"
            type="password"
            aria-label={t("Password")}
            placeholder={t("Password")}
            autoComplete="off"
            autoFocus
          />
          <button className="primary">{t("Open")}</button>
        </form>
        <p role="status">
          {password.wrong
            ? t("That password is not right. Try again.")
            : t("Clover does not store the password.")}
        </p>
      </section>
    );
  return (
    <section className="file-view" aria-label={file.name} aria-busy="true">
      <LoaderCircle className="spin" />
      <p role="status">{t("Opening the PDF…")}</p>
    </section>
  );
}

// A small PDF can consist of text only. A text file that is only named like one,
// such as a Git LFS pointer, opens as text.
const isPdf = (file: Doc) =>
  /\.pdf$/i.test(file.name) &&
  (!!file.bytes || file.source.startsWith("%PDF-"));

export default {
  label: msg("PDF"),
  opens: isPdf,
  View: PdfView,
} satisfies FileViewType;
