import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { rich } from "../i18n/rich";
import { t } from "../i18n/translate";
import { allFolders, type Workspace } from "../model";
import { defineName, isDefine } from "../project/buildOptions";
import { headerFolders } from "../project/changeProject";
import type { BuildOptions } from "../project/buildOptions";
import { projectFileName } from "../project/projectFile";
import { projectOptions } from "../project/projectOptions";
import { IconButton, Modal } from "../ui/common";
import "./project.css";

type Define = { name: string; value: string };
const toDefine = (define: string): Define => {
  const name = /^[^=]*/.exec(define)![0];
  return { name, value: define.slice(name.length + 1) };
};
const toText = ({ name, value }: Define) =>
  value.trim() ? `${name.trim()}=${value.trim()}` : name.trim();

function defineProblem(defines: Define[]) {
  const names = new Set<string>();
  for (const define of defines) {
    const text = toText(define);
    if (!isDefine(text))
      return t(
        "{name} is not a name for a define. Use letters, digits and _, and start with a letter.",
        { name: define.name.trim() },
      );
    const name = defineName(text);
    if (names.has(name)) return t("{name} is there twice.", { name });
    names.add(name);
  }
}

// Where the headers of a project are, and which macros it is compiled with.
export function ProjectDialog({
  workspace,
  program,
  save,
  openFile,
  close,
}: {
  workspace: Workspace;
  // The path of the program on show, or "" for the whole project.
  program: string;
  save: (options: BuildOptions) => void;
  openFile: (path: string) => void;
  close: () => void;
}) {
  const options = projectOptions(workspace.files, program);
  const { build, from, file, path, problem } = options;
  const [include, setInclude] = useState(options.include);
  const [defines, setDefines] = useState(() => options.defines.map(toDefine));
  const [error, setError] = useState<string>();
  const folders = useMemo(() => {
    const first = headerFolders(workspace);
    return [
      ...first,
      ...allFolders(workspace).filter((folder) => !first.includes(folder)),
    ];
  }, [workspace]);
  const offered = folders.filter((folder) => !include.includes(folder));
  const changeDefine = (at: number, patch: Partial<Define>) => {
    setError(undefined);
    setDefines(
      defines.map((define, i) => (i === at ? { ...define, ...patch } : define)),
    );
  };

  if (problem)
    return (
      <Modal title={t("Project settings")} close={close}>
        <p role="alert">{problem}</p>
        <div className="actions">
          <button onClick={close}>{t("Cancel")}</button>
          <button
            data-focus
            className="primary"
            onClick={() => {
              close();
              openFile(path);
            }}
          >
            {t("Open {file}", { file: projectFileName })}
          </button>
        </div>
      </Modal>
    );

  const own = file.include || file.defines;
  return (
    <Modal title={t("Project settings")} close={close}>
      <form
        className="project-settings"
        onSubmit={(e) => {
          e.preventDefault();
          const used = defines.filter(({ name, value }) => name || value);
          const wrong = defineProblem(used);
          if (wrong) return setError(wrong);
          save({ include, defines: used.map(toText) });
          close();
        }}
      >
        <p className="muted">
          {from.length && !own
            ? rich(
                "Read from <b>{file}</b>. What you change here is kept in {settings}.",
                { file: from.join(", "), settings: projectFileName },
              )
            : t(
                "For the programs of this workspace. They are kept in {settings}, so they go wherever the project goes.",
                { settings: projectFileName },
              )}
        </p>
        <fieldset>
          <legend>{t("Header folders")}</legend>
          <p className="muted">
            {t(
              "Where #include looks, besides the folder of the file and the workspace root.",
            )}
          </p>
          {include.length > 0 && (
            <ul>
              {include.map((folder) => (
                <li key={folder}>
                  <code>{folder || t("Workspace root")}</code>
                  <IconButton
                    type="button"
                    label={t("Remove {name}", { name: folder })}
                    onClick={() =>
                      setInclude(include.filter((other) => other !== folder))
                    }
                  >
                    <X />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
          {offered.length > 0 ? (
            <select
              aria-label={t("Add a folder")}
              value=""
              onChange={(e) => setInclude([...include, e.target.value])}
            >
              <option value="">{t("Add a folder…")}</option>
              {offered.map((folder) => (
                <option key={folder}>{folder}</option>
              ))}
            </select>
          ) : (
            !include.length && <p>{t("This workspace has no folders yet.")}</p>
          )}
        </fieldset>
        <fieldset>
          <legend>{t("Defines")}</legend>
          <p className="muted">
            {rich("Like <code>-DNAME=value</code>. The value can be empty.")}
          </p>
          {defines.map((define, i) => (
            <div className="project-define" key={i}>
              <input
                aria-label={t("Name")}
                placeholder="MAX_ITEMS"
                value={define.name}
                autoFocus={!define.name}
                spellCheck={false}
                autoCapitalize="none"
                onChange={(e) => changeDefine(i, { name: e.target.value })}
              />
              <span aria-hidden>=</span>
              <input
                aria-label={t("Value")}
                placeholder={'64, "text"'}
                value={define.value}
                spellCheck={false}
                autoCapitalize="none"
                onChange={(e) => changeDefine(i, { value: e.target.value })}
              />
              <IconButton
                type="button"
                label={t("Remove {name}", { name: define.name })}
                onClick={() => {
                  setError(undefined);
                  setDefines(defines.filter((_, at) => at !== i));
                }}
              >
                <X />
              </IconButton>
            </div>
          ))}
          <button
            type="button"
            className="border"
            onClick={() => setDefines([...defines, { name: "", value: "" }])}
          >
            <Plus />
            {t("Add a define")}
          </button>
        </fieldset>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          {own && from.length > 0 && (
            <button
              type="button"
              className="project-follow"
              onClick={() => {
                setError(undefined);
                setInclude(build.include);
                setDefines(build.defines.map(toDefine));
              }}
            >
              {t("Use those of {file}", { file: from.join(", ") })}
            </button>
          )}
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button data-focus className="primary">
            {t("Save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
