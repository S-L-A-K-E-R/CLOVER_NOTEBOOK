import { Modal } from "../ui/common";
import { guides } from "./guides";
import type { Commands } from "./types";
import "./start.css";
import "./tutorial.css";
import { t } from "../i18n/translate";

export function GuideDialog({
  id,
  commands: c,
  close,
}: {
  id: string;
  commands: Commands;
  close: () => void;
}) {
  const index = guides.findIndex((guide) => guide.id === id);
  const guide = guides[index];
  if (!guide) return null;
  const next = guides[(index + 1) % guides.length];
  const { action } = guide;
  return (
    <Modal title={t(guide.title)} close={close} page={index}>
      <div className="tutorial">
        <ol className="guide-steps" key={id}>
          {guide.steps().map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
        <div className="actions">
          <button onClick={() => c.showDialog({ type: "guide", id: next.id })}>
            {t("Next: {title}", { title: t(next.title) })}
          </button>
          {action && (
            <button
              className="primary"
              onClick={() => {
                close();
                action.do(c);
              }}
            >
              {t(action.label)}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
