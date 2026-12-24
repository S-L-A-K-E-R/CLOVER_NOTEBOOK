import {
  Download,
  FileText,
  Globe,
  Image as ImageIcon,
  LoaderCircle,
  Printer,
} from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  compareNames,
  type Doc,
  type Settings,
  type Workspace,
} from "../model";
import type { Notify } from "../notice";
import { basename } from "../paths";
import { textSizes, type PrintOptions } from "../print/options";
import {
  maxPictures,
  pagePictures,
  printDocument,
  type Print,
} from "../print/output";
import { planPages } from "../print/pages";
import { isPrintable, readSection } from "../print/sections";
import { err } from "../runtime/protocol";
import { BrandMark, BrandTitle } from "../ui/Brand";
import { download, Modal } from "../ui/common";
import { printPage } from "../ui/printPage";
import { isCSource } from "../workspace";
import { PagePreview } from "./PagePreview";
import "./print.css";

// The pages are plain HTML, so they need the logos as text.
function markup(node: ReactNode) {
  const holder = document.createElement("div");
  const root = createRoot(holder);
  flushSync(() => root.render(node));
  const { innerHTML } = holder;
  root.unmount();
  return innerHTML;
}
const mark = markup(<BrandMark small />);
const logo = markup(<BrandTitle />);

const formatChoices = [
  ["pdf", "PDF or paper", <FileText />],
  ["web", "Web page", <Globe />],
  ["image", "Picture", <ImageIcon />],
] as const;
const designChoices = [
  ["clover", "Clover"],
  ["simple", "Simple"],
  ["window", "Window"],
  ["listing", "Listing"],
] as const;
const colorChoices = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["mono", "Black & white"],
] as const;

type Scope = "chosen" | "open" | "c" | "all";

export default function PrintDialog({
  workspace,
  chosen,
  settings,
  change,
  notify,
  close,
}: {
  workspace: Workspace;
  chosen: Doc[];
  settings: Settings;
  change: (options: PrintOptions) => void;
  notify: Notify;
  close: () => void;
}) {
  const options = settings.print;
  const set = (patch: Partial<PrintOptions>) =>
    change({ ...options, ...patch });
  const [scope, setScope] = useState<Scope>("chosen");
  const [busy, setBusy] = useState("");
  const [fonts, setFonts] = useState<{ family: string; charWidth: number }>();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  // The code font. Its width decides how much fits on a line.
  useLayoutEffect(() => {
    const family = getComputedStyle(panel.current!)
      .getPropertyValue("--mono")
      .trim();
    const measure = () => {
      const canvas = document.createElement("canvas").getContext("2d")!;
      canvas.font = `100px ${family}`;
      const charWidth = canvas.measureText("0".repeat(50)).width / 5000;
      if (open.current) setFonts({ family, charWidth });
    };
    void Promise.allSettled(
      [400, 700].map((weight) =>
        document.fonts.load(`${weight} 100px ${family}`),
      ),
    ).then(measure);
  }, []);

  const scopes = useMemo(() => {
    const all = workspace.files
      .filter(isPrintable)
      .sort((a, b) => compareNames(a.name, b.name));
    // Runs and edits can go on, so take the files as they are now.
    const ids = new Set(chosen.map((f) => f.id));
    const picked = all.filter((f) => ids.has(f.id));
    const tabs = new Set(workspace.tabs);
    const lists: [Scope, string, Doc[]][] = [
      [
        "chosen",
        picked.length === 1
          ? picked[0].name
          : picked.length === all.length
            ? "All files"
            : "Selected files",
        picked,
      ],
      ["open", "Open tabs", all.filter((f) => tabs.has(f.id))],
      ["c", "C files, headers and notebooks", all.filter(isCSource)],
      ["all", "All files", all],
    ];
    // Each list of files only once.
    const seen = new Set<string>();
    return lists.filter(([, , files]) => {
      const key = files.map((f) => f.id).join();
      return files.length > 0 && !seen.has(key) && seen.add(key);
    });
  }, [workspace.files, workspace.tabs, chosen]);
  const files = (scopes.find(([name]) => name === scope) ?? scopes[0])?.[2];

  const single = files?.length === 1;
  const standardTitle = single ? basename(files[0].name) : workspace.name;
  const [ownTitle, setOwnTitle] = useState<string>();
  const [subtitle, setSubtitle] = useState("");
  const title = ownTitle?.trim() || standardTitle;

  const sections = useMemo(
    () => (files ?? []).map((file) => readSection(file, settings.indent)),
    [files, settings.indent],
  );
  const plan = useMemo(
    () =>
      fonts && sections.length
        ? planPages(sections, options, fonts.charWidth)
        : undefined,
    [sections, options, fonts],
  );
  const print = useMemo<Print | undefined>(
    () =>
      plan &&
      fonts && {
        plan,
        font: fonts.family,
        ligatures: settings.ligatures,
        titles: {
          title,
          subtitle: subtitle.trim(),
          date: new Date().toLocaleDateString("en", { dateStyle: "long" }),
          mark,
          logo,
        },
      },
    [plan, fonts, settings.ligatures, title, subtitle],
  );

  const pages = plan?.pages.length ?? 0;
  const tooMany = options.format === "image" && pages > maxPictures;
  async function finish() {
    if (!print || busy) return;
    setBusy("Preparing…");
    try {
      const name = title.replace(/[\x00-\x1f<>:"/\\|?*]/g, "-");
      if (options.format === "image") {
        const pictures = await pagePictures(print, (done) =>
          setBusy(`Page ${done} of ${pages}`),
        );
        if (pictures.length === 1) download(name + ".png", pictures[0]);
        else {
          const { zipSync } = await import("fflate");
          const digits = String(pictures.length).length;
          const entries = await Promise.all(
            pictures.map(async (picture, i) => [
              `${name}-${String(i + 1).padStart(digits, "0")}.png`,
              new Uint8Array(await picture.arrayBuffer()),
            ]),
          );
          // PNG is compressed already.
          download(
            name + "-pictures.zip",
            zipSync(Object.fromEntries(entries), { level: 0 }),
          );
        }
        notify(
          pages === 1 ? "Downloaded 1 picture" : `Downloaded ${pages} pictures`,
        );
      } else {
        const html = await printDocument(print);
        if (options.format === "web") {
          download(name + ".html", new Blob([html], { type: "text/html" }));
          notify(`Downloaded ${name}.html`);
        } else if (open.current) await printPage(html, name);
      }
    } catch (e) {
      notify("Export failed · " + err(e), "error");
    } finally {
      setBusy("");
    }
  }

  const check = (key: keyof PrintOptions, name: string) => (
    <label>
      <input
        type="checkbox"
        checked={options[key] as boolean}
        onChange={(e) => set({ [key]: e.target.checked })}
      />
      {name}
    </label>
  );
  const group = (name: string, className: string, children: ReactNode) => (
    <div role="group" aria-label={name} className="print-group">
      <span aria-hidden="true">{name}</span>
      <div className={className}>{children}</div>
    </div>
  );
  const FormatIcon = options.format === "pdf" ? Printer : Download;
  return (
    <Modal title="Print or export" close={close} wide>
      <div className="print-window" ref={panel}>
        <div className="print-options">
          <div>
            {group(
              "Format",
              "print-switch",
              formatChoices.map(([format, name, icon]) => (
                <button
                  key={format}
                  aria-pressed={options.format === format}
                  onClick={() => set({ format })}
                >
                  {icon}
                  {name}
                </button>
              )),
            )}
            <label className="print-group">
              <span>Files</span>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as Scope)}
              >
                {scopes.map(([value, name, { length }]) => (
                  <option key={value} value={value}>
                    {value === "chosen" && length === 1
                      ? name
                      : `${name} (${length})`}
                  </option>
                ))}
              </select>
            </label>
            {group(
              "Design",
              "print-designs",
              designChoices.map(([design, name]) => (
                <button
                  key={design}
                  aria-pressed={options.design === design}
                  onClick={() => set({ design })}
                >
                  <Thumbnail design={design} />
                  {name}
                </button>
              )),
            )}
            {group(
              "Colors",
              "print-switch",
              colorChoices.map(([colors, name]) => (
                <button
                  key={colors}
                  aria-pressed={options.colors === colors}
                  onClick={() => set({ colors })}
                >
                  {name}
                </button>
              )),
            )}
            {group(
              "Show",
              "print-checks",
              <>
                {check("lineNumbers", "Line numbers")}
                {check("border", "Border")}
                {check("fileNames", "File names")}
                {check("header", "Title and date")}
                {check("pageNumbers", "Page numbers")}
                {check("titlePage", "Title page")}
                {!single && check("contents", "Contents")}
                {!single && check("newPages", "New page per file")}
              </>,
            )}
            <div className="print-texts">
              <label>
                <span>Title</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder={standardTitle}
                  value={ownTitle ?? ""}
                  onChange={(e) => setOwnTitle(e.target.value)}
                />
              </label>
              {options.titlePage && (
                <>
                  <label>
                    <span>Subtitle</span>
                    <input
                      type="text"
                      maxLength={240}
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                    />
                  </label>
                  <label>
                    <span>Author</span>
                    <input
                      type="text"
                      maxLength={120}
                      value={options.author}
                      onChange={(e) => set({ author: e.target.value })}
                    />
                  </label>
                </>
              )}
              <label>
                <span>Paper</span>
                <select
                  value={options.paper}
                  onChange={(e) =>
                    set({ paper: e.target.value as PrintOptions["paper"] })
                  }
                >
                  <option value="a4">A4</option>
                  <option value="letter">US Letter</option>
                </select>
              </label>
              <label>
                <span>Direction</span>
                <select
                  value={options.landscape ? "landscape" : "portrait"}
                  onChange={(e) =>
                    set({ landscape: e.target.value === "landscape" })
                  }
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </label>
              <label htmlFor={id + "-size"}>
                <span>Text size</span>
                <input
                  id={id + "-size"}
                  type="range"
                  {...textSizes}
                  value={options.textSize}
                  aria-valuetext={options.textSize + " points"}
                  onChange={(e) => set({ textSize: +e.target.value })}
                />
                <output>{options.textSize} pt</output>
              </label>
            </div>
          </div>
          <div className="print-finish">
            <small>
              {tooMany
                ? `Pictures are limited to ${maxPictures} pages. Choose fewer files, or PDF.`
                : options.format === "pdf"
                  ? "For a PDF, choose Save as PDF as the printer."
                  : options.format === "web"
                    ? "One file that opens in any browser, also offline."
                    : pages > 1
                      ? `A ZIP with ${pages} PNG pictures.`
                      : "One PNG picture."}
            </small>
            <button
              className="primary"
              data-focus
              disabled={!print || !!busy || tooMany}
              onClick={() => void finish()}
            >
              {busy ? <LoaderCircle className="spin" /> : <FormatIcon />}
              {busy ||
                (options.format === "pdf"
                  ? "Print or save as PDF…"
                  : options.format === "web"
                    ? "Download web page"
                    : pages > 1
                      ? "Download pictures"
                      : "Download picture")}
            </button>
          </div>
        </div>
        {print ? (
          <PagePreview print={print} label="Preview of the pages" />
        ) : (
          <div className="page-preview" aria-busy={!!files} />
        )}
      </div>
    </Modal>
  );
}

function Thumbnail({ design }: { design: PrintOptions["design"] }) {
  const lines = [30, 22, 34, 18, 27, 12];
  return (
    <svg viewBox="0 0 56 68" aria-hidden="true">
      <rect className="paper" width="56" height="68" rx="2" />
      {design === "listing" &&
        [0, 1, 2].map((i) => (
          <rect
            key={i}
            className="stripe"
            x="6"
            y={18 + i * 16}
            width="44"
            height="8"
          />
        ))}
      {design === "listing" &&
        Array.from({ length: 16 }, (_, i) => (
          <circle
            key={i}
            className="dot"
            cx={i % 2 ? 53 : 3}
            cy={5 + (i >> 1) * 8.3}
            r="1.2"
          />
        ))}
      {design === "clover" && (
        <>
          <path className="tint" d="M6 7H46L50 11V62H10L6 58Z" />
          <path className="mint" d="M6 7H7.6V60L6 58Z" />
        </>
      )}
      {design === "window" && (
        <>
          <rect className="tint" x="6" y="7" width="44" height="54" rx="3" />
          <circle cx="10.5" cy="11.5" r="1.5" fill="#ff5f57" />
          <circle cx="15" cy="11.5" r="1.5" fill="#febc2e" />
          <circle cx="19.5" cy="11.5" r="1.5" fill="#28c840" />
        </>
      )}
      {design !== "window" && (
        <rect className="ink" x="11" y="11" width="16" height="2.4" />
      )}
      {design === "simple" && (
        <rect className="ink" x="8" y="16" width="40" height="0.8" />
      )}
      {lines.map((width, i) => (
        <rect
          key={i}
          className="text"
          x={i % 5 ? 15 : 11}
          y={21 + i * 6.4}
          width={width}
          height="2"
        />
      ))}
    </svg>
  );
}
