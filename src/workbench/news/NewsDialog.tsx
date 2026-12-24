import { useEffect, useRef } from "react";
import { Modal } from "../../ui/common";
import { formatNewsDate } from "./files";
import { updates } from "./updates";
import "./news.css";
import { t } from "../../i18n/translate";

// Every update as a short article, with a list of titles to jump between them.
export function NewsDialog({ id, close }: { id?: string; close: () => void }) {
  const articles = useRef<HTMLDivElement>(null);
  const show = (id: string) =>
    articles.current
      ?.querySelector(`[data-update="${id}"]`)
      ?.scrollIntoView({ block: "start" });
  // The dialog is on screen by the time effects run.
  useEffect(() => {
    if (id) show(id);
  }, [id]);
  return (
    <Modal title={t("What’s new")} close={close}>
      <div className="news">
        <nav aria-label={t("Updates")}>
          {updates.map((update) => (
            <button key={update.id} dir="auto" onClick={() => show(update.id)}>
              {update.title}
            </button>
          ))}
        </nav>
        <div ref={articles}>
          {updates.map(({ id, Banner, pictures, link, ...update }) => (
            <article key={id} data-update={id} aria-label={update.title}>
              <Banner />
              <time dateTime={update.date}>{formatNewsDate(update.date)}</time>
              <h3 dir="auto">{update.title}</h3>
              <p dir="auto">{update.text}</p>
              <ul dir="auto">
                {update.details.map((detail, i) => (
                  <li key={i}>{detail}</li>
                ))}
              </ul>
              {link && (
                <a href={link.url} target="_blank" rel="noreferrer">
                  {link.label}
                </a>
              )}
              {pictures?.map(({ src, alt }) => (
                <img
                  key={src}
                  src={src}
                  alt={alt}
                  width="1200"
                  height="750"
                  loading="lazy"
                  // Pictures are not kept for offline use.
                  onError={(e) => (e.currentTarget.hidden = true)}
                />
              ))}
            </article>
          ))}
        </div>
      </div>
    </Modal>
  );
}
