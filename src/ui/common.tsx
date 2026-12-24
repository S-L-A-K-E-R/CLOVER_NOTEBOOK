import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import {
  FileText,
  X,
  FileImage,
  FileJson,
  FileSpreadsheet,
} from "lucide-react";
import { isCsv } from "../csv";
import { isImage } from "../images";
import { isCppSource, isHeader, isNotebook } from "../language";
import { BrandMark, LetterMark } from "./Brand";
import { SmoothHeight } from "./Rearrange";
import { dialogIn, dialogOut } from "./motion";
import { keyNames, t } from "../i18n/translate";
// Short captions replace icons without changing accessible names or tooltips.
export const TextOnly = createContext(false);

export function IconButton({
  textLabel,
  label,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  textLabel?: string;
}) {
  const textOnly = useContext(TextOnly);
  return (
    <button
      aria-label={label}
      title={label}
      className={"icon " + className}
      {...rest}
    >
      {textOnly ? (textLabel ?? label) : children}
    </button>
  );
}
export function FileIcon({ name }: { name: string }) {
  if (useContext(TextOnly)) return null;
  if (isNotebook(name))
    return (
      <span className="file-mark" aria-hidden="true">
        <BrandMark small />
        {name.endsWith(".cppcnb") && <small>++</small>}
      </span>
    );
  if (name.endsWith(".c"))
    return (
      <span className="file-mark c-logo">
        <LetterMark />
      </span>
    );
  if (isCppSource(name))
    return (
      <span className="file-mark c-logo" aria-hidden="true">
        <LetterMark />
        <small>++</small>
      </span>
    );
  if (isHeader(name) && !name.endsWith(".h"))
    return (
      <span className="file-letter h-logo" aria-hidden="true">
        H<small>++</small>
      </span>
    );
  if (name.endsWith(".h")) return <span className="file-letter h-logo">H</span>;
  if (isCsv(name)) return <FileSpreadsheet size={16} className="mint" />;
  if (name.endsWith(".json")) return <FileJson size={16} />;
  if (isImage(name)) return <FileImage size={16} />;
  return <FileText size={16} />;
}
export function Modal({
  title,
  children,
  close,
  wide = false,
  page,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  // Identifies the tab on show, so a change of height can be eased.
  page?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Close while the dialog is still mounted so the browser restores focus.
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    // Outlined even after a mouse click, to show what Enter will do.
    d.querySelector<HTMLElement>("[data-focus]")?.focus({ focusVisible: true });
    dialogIn(d);
    return () => {
      dialogOut(d);
      d.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <IconButton label={t("Close")} onClick={close}>
            <X />
          </IconButton>
        </header>
        <SmoothHeight className="modal-body" page={page}>
          {children}
        </SmoothHeight>
      </div>
    </dialog>
  );
}
export function download(name: string, data: string | Blob | Uint8Array) {
  const blob =
    data instanceof Blob
      ? data
      : new Blob([typeof data === "string" ? data : Uint8Array.from(data)], {
          type:
            typeof data === "string"
              ? "text/plain;charset=utf-8"
              : "application/octet-stream",
        });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export function keyHint(key: string) {
  return <kbd>{keyNames(key)}</kbd>;
}
