import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Pause,
  Play,
  Redo2,
  Square,
} from "lucide-react";
import { keyNames, t, translateMessage } from "../i18n/translate";
import { basename } from "../paths";
import type { Stopped } from "../runtime/debugger/protocol";
import { IconButton } from "../ui/common";
import type { Debugger } from "./useDebugger";

function reasonText({ reason, message }: Stopped) {
  if (reason === "crash") return t("The program crashed");
  if (message) return t("Stopped, because the condition does not work");
  if (reason === "breakpoint") return t("Stopped at a breakpoint");
  if (reason === "start") return t("Stopped at the first line");
  return t("Stopped");
}

/** Above the editor while a program is in the debugger. */
export function DebugBar({
  debug,
  stop,
  showPlace,
}: {
  debug: Debugger;
  stop: () => void;
  showPlace: () => void;
}) {
  const { stopped, frame, outdated } = debug;
  const crashed = stopped?.reason === "crash";
  const label = (text: string, key: string) => `${text} (${keyNames(key)})`;
  return (
    <div
      className={"debug-bar" + (crashed ? " crash" : "")}
      role="group"
      aria-label={t("Debugger")}
    >
      <p role="status">
        <b>{stopped ? reasonText(stopped) : t("Running in the debugger")}</b>
        {frame && (
          <button className="link" onClick={showPlace} title={frame.file}>
            {basename(frame.file)}:{frame.line}
          </button>
        )}
        {stopped?.message && <span>{translateMessage(stopped.message)}</span>}
        {stopped && outdated && (
          <span>{t("The code changed. Start again to use it.")}</span>
        )}
      </p>
      {stopped && !crashed && (
        <>
          <IconButton
            label={label(t("Continue"), "F8")}
            textLabel={t("Continue")}
            className="go-on"
            onClick={() => debug.go("on")}
          >
            <Play fill="currentColor" />
          </IconButton>
          <IconButton
            label={label(t("Step over"), "F10")}
            textLabel={t("Over")}
            onClick={() => debug.go("over")}
          >
            <Redo2 />
          </IconButton>
          <IconButton
            label={label(t("Step into"), "F7")}
            textLabel={t("Into")}
            onClick={() => debug.go("into")}
          >
            <ArrowDownToLine />
          </IconButton>
          <IconButton
            label={label(t("Step out"), "Shift + F7")}
            textLabel={t("Out")}
            onClick={() => debug.go("out")}
          >
            <ArrowUpFromLine />
          </IconButton>
        </>
      )}
      {!stopped && (
        <IconButton
          label={t("Pause")}
          textLabel={t("Pause")}
          onClick={debug.pause}
        >
          <Pause fill="currentColor" />
        </IconButton>
      )}
      <IconButton
        label={label(t("Stop"), "Shift + F8")}
        textLabel={t("Stop")}
        className="halt"
        onClick={stop}
      >
        <Square fill="currentColor" />
      </IconButton>
    </div>
  );
}
