import { useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { Blocks, Download, Play, Plus, Trash2 } from "lucide-react";
import { runExtension, type Extension, type Result } from "../extensions/host";
import type { Doc } from "../model";
import template from "../../examples/comment-lines.js?raw";
import { download, IconButton } from "./common";
import { t } from "../i18n/translate";

type Props = {
  extensions: Extension[];
  change: React.Dispatch<React.SetStateAction<Extension[]>>;
  file?: Doc;
  active: string;
  editor: () => EditorView | undefined;
  onApply: () => void;
};

type Preview = Result & {
  view: EditorView;
  state: EditorView["state"];
  name: string;
};

export function Extensions({
  extensions,
  change,
  file,
  active,
  editor,
  onApply,
}: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [running, setRunning] = useState("");
  const [error, setError] = useState("");
  const [preview, show] = useState<Preview>();
  const index = file?.cells?.findIndex((c) => c.id === active) ?? -1;
  const cell = file?.cells?.[index];

  useEffect(() => () => controller.current?.abort(), []);

  async function load(module: File) {
    setError("");
    if (
      !/\.m?js$/i.test(module.name) ||
      !module.size ||
      module.size > 256 * 1024
    )
      return setError(t("Choose a non-empty .js or .mjs file up to 256 KiB."));
    if (extensions.some((ext) => ext.name === module.name))
      return setError(t("Remove the previous copy first."));
    try {
      const source = await module.text();
      change((list) =>
        list.some((ext) => ext.name === module.name)
          ? list
          : [...list, { name: module.name, source }],
      );
    } catch {
      setError(t("Could not read the file."));
    }
  }

  async function run(ext: Extension) {
    setError("");
    show(undefined);
    const view = editor();
    if (!file || !view)
      return setError(t("Open a file or edit a notebook cell first."));
    const state = view.state;
    const { from, to } = state.selection.main;
    const task = new AbortController();
    controller.current = task;
    setRunning(ext.name);
    try {
      const result = await runExtension(
        ext,
        {
          fileName: file.name,
          cell: cell ? { index: index + 1, kind: cell.kind } : null,
          source: state.doc.toString(),
          selection: state.sliceDoc(from, to),
          from,
          to,
        },
        task.signal,
      );
      show({ ...result, view, state, name: ext.name });
    } catch (e) {
      if (!task.signal.aborted)
        setError(e instanceof Error ? e.message : t("Extension failed."));
    } finally {
      controller.current = null;
      setRunning("");
    }
  }

  function apply({ view, state, insert }: Preview) {
    show(undefined);
    if (
      !insert ||
      view !== editor() ||
      view.state.doc !== state.doc ||
      !view.state.selection.eq(state.selection)
    )
      return setError(
        t("The editor or selection changed. Run the extension again."),
      );
    const { from, to } = state.selection.main;
    const text = state.toText(insert);
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length },
      scrollIntoView: true,
    });
    view.focus();
    onApply();
  }

  return (
    <div className="side-body extensions">
      <input
        hidden
        ref={picker}
        type="file"
        accept=".js,.mjs"
        aria-label={t("Local extension")}
        onChange={(event) => {
          const module = event.target.files?.[0];
          event.target.value = "";
          if (module) void load(module);
        }}
      />
      <button className="primary" onClick={() => picker.current?.click()}>
        <Plus />
        {t("Load extension")}
      </button>
      <p>
        {t(
          "Load trusted .js or .mjs files for this tab only. Each extension reads the active file or cell when you run it. Reload to clear all.",
        )}
      </p>
      <button
        className="link"
        onClick={() => download("comment-lines.js", template)}
      >
        <Download />
        {t("Download example")}
      </button>
      {extensions.length > 0 && (
        <div className="extension-target">
          {file
            ? file.name + (cell ? " · Cell " + (index + 1) : "")
            : t("No active file")}
        </div>
      )}
      {extensions.map((ext) => (
        <div
          className="extension-item"
          role="group"
          aria-label={ext.name}
          key={ext.name}
        >
          <div className="extension-row">
            <Blocks className="mint" />
            <strong>{ext.name}</strong>
            <IconButton
              label={t("Remove {name}", { name: ext.name })}
              textLabel={t("Remove")}
              onClick={() => {
                if (running === ext.name) controller.current?.abort();
                if (preview?.name === ext.name) show(undefined);
                setError("");
                change((list) => list.filter((item) => item !== ext));
              }}
            >
              <Trash2 />
            </IconButton>
          </div>
          <button
            className="border"
            disabled={!file || !!running}
            onClick={() => run(ext)}
          >
            <Play />
            {running === ext.name ? t("Running…") : t("Run extension")}
          </button>
          {preview?.name === ext.name && (
            <div className="extension-result" role="status">
              {preview.message}
              {preview.insert && (
                <>
                  <pre>{preview.insert}</pre>
                  <button className="primary" onClick={() => apply(preview)}>
                    {preview.state.selection.main.empty
                      ? t("Insert at cursor")
                      : t("Replace selection")}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      ))}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
