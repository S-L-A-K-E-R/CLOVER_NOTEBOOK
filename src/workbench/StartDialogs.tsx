import { formatNewsDate, news } from "../news";
import { Modal } from "../ui/common";
import { guides } from "./guides";
import type { Commands } from "./types";
import "./start.css";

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
    <Modal title={guide.title} close={close} page={index}>
      <ol className="guide-steps" key={id}>
        {guide.steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      <div className="actions">
        <button onClick={() => c.showDialog({ type: "guide", id: next.id })}>
          Next: {next.title}
        </button>
        {action && (
          <button
            className="primary"
            onClick={() => {
              close();
              action.do(c);
            }}
          >
            {action.label}
          </button>
        )}
      </div>
    </Modal>
  );
}

export function NewsDialog({ close }: { close: () => void }) {
  return (
    <Modal title="What’s new" close={close}>
      {news.map((entry) => (
        <article className="news-entry" key={entry.title}>
          <time dateTime={entry.date}>{formatNewsDate(entry.date)}</time>
          <h3>{entry.title}</h3>
          <p>{entry.text}</p>
          {entry.link && (
            <a href={entry.link.url} target="_blank" rel="noreferrer">
              {entry.link.label}
            </a>
          )}
        </article>
      ))}
    </Modal>
  );
}
