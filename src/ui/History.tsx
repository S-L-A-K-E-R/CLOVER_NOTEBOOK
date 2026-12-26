import {
  Camera,
  Clock3,
  CloudDownload,
  CopyPlus,
  FileInput,
  FileSymlink,
  FilePlus2,
  Flag,
  FolderInput,
  Pencil,
  Plus,
  Replace,
  ReplaceAll,
  RotateCcw,
  TextCursorInput,
  Trash2,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import {
  currentStep,
  describeStep,
  stepDetail,
  type HistoryStep,
  type StepKind,
} from "../history";
import type { Doc } from "../model";
import { IconButton } from "./common";
import { Rearrange } from "./Rearrange";
import "./history.css";
import { markup } from "../i18n/rich";
import { locale, t } from "../i18n/translate";

const icons: Record<StepKind, LucideIcon> = {
  created: FilePlus2,
  copied: CopyPlus,
  imported: FileInput,
  received: CloudDownload,
  edited: Pencil,
  formatted: WandSparkles,
  symbol: ReplaceAll,
  paths: FileSymlink,
  renamed: TextCursorInput,
  moved: FolderInput,
  deleted: Trash2,
  replaced: Replace,
  restored: RotateCcw,
  snapshot: Camera,
  start: Flag,
};

const time = (when: number) =>
  new Date(when).toLocaleTimeString(locale(), {
    hour: "2-digit",
    minute: "2-digit",
  });
function day(when: number) {
  const date = new Date(when);
  const yesterday = new Date();
  if (date.toDateString() === yesterday.toDateString()) return t("Today");
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return t("Yesterday");
  return date.toLocaleDateString(locale(), { dateStyle: "medium" });
}

export type HistoryCommands = {
  steps: HistoryStep[];
  saveSnapshot: () => void;
  goBack: (step: HistoryStep) => void;
  openCopy: (step: HistoryStep) => void;
  clear: () => void;
};

export function HistoryPanel({
  file,
  steps,
  saveSnapshot,
  goBack,
  openCopy,
  clear,
}: HistoryCommands & { file?: Doc }) {
  const current = currentStep(steps, file);
  return (
    <div className="side-body">
      <button className="border" disabled={!file} onClick={saveSnapshot}>
        <Plus />
        {t("Save snapshot")}
      </button>
      <p>
        {steps.length
          ? t(
              "Click a line to go back to it. The present version stays in the list.",
            )
          : t(
              "What you do to your files will be listed here, so that you can go back.",
            )}
      </p>
      <Rearrange
        className="history-steps"
        order={steps.map((s) => s.id).join()}
      >
        {steps.map((step, i) => {
          const heading = day(step.when);
          return [
            (!i || heading !== day(steps[i - 1].when)) && (
              <h3 key={heading} data-item={heading}>
                {heading}
              </h3>
            ),
            <Row
              key={step.id}
              step={step}
              current={step === current}
              goBack={goBack}
              openCopy={openCopy}
            />,
          ];
        })}
      </Rearrange>
      {steps.length > 0 && (
        <button className="link" onClick={clear}>
          {t("Clear history")}
        </button>
      )}
    </div>
  );
}

function Row({
  step,
  current,
  goBack,
  openCopy,
}: {
  step: HistoryStep;
  current: boolean;
  goBack: (step: HistoryStep) => void;
  openCopy: (step: HistoryStep) => void;
}) {
  const { kind, file, when, back, added, removed, count } = step;
  const Icon = kind ? icons[kind] : Clock3;
  const title = describeStep(step);
  const detail =
    back === undefined
      ? stepDetail(step)
      : t("to {time}", {
          time:
            new Date(back).toDateString() === new Date().toDateString()
              ? time(back)
              : `${day(back)}, ${time(back)}`,
        });
  const content = (
    <>
      <Icon />
      <span className="history-text">
        <span className="history-title">
          {markup(t(title.title), { file: title.file })}
        </span>
        <small>
          <time dateTime={new Date(when).toISOString()}>{time(when)}</time>
          {!!added && <span className="history-added">+{added}</span>}
          {!!removed && <span className="history-removed">−{removed}</span>}
          {detail && <span className="history-detail">{detail}</span>}
        </small>
      </span>
    </>
  );
  // A line for many files only says what happened. They have no single state.
  return (
    <div className="history-step" data-item={step.id} data-kind={kind}>
      {count ? (
        <div className="history-main" title={detail}>
          {content}
        </div>
      ) : (
        <>
          <button
            className="history-main"
            aria-current={current || undefined}
            title={[file.name, detail, new Date(when).toLocaleString(locale())]
              .filter(Boolean)
              .join("\n")}
            onClick={() => goBack(step)}
          >
            {content}
          </button>
          <IconButton
            label={t("Open this version as a copy")}
            textLabel={t("Copy")}
            onClick={() => openCopy(step)}
          >
            <CopyPlus />
          </IconButton>
        </>
      )}
    </div>
  );
}
