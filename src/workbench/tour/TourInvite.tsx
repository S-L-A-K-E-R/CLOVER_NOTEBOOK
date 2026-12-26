import { BrandMark } from "../../ui/Brand";
import { rise } from "../../ui/motion";
import { t } from "../../i18n/translate";
import "./tour.css";

/** Offers the tour on a first visit, in a corner and without taking the focus. */
export function TourInvite({
  accept,
  decline,
}: {
  accept: () => void;
  decline: () => void;
}) {
  return (
    <aside className="tour-invite" aria-labelledby="tour-invite" ref={rise}>
      <BrandMark />
      <div>
        <h2 id="tour-invite">{t("Welcome to Clover Notebook")}</h2>
        <p>
          {t(
            "Would you like a short tour of where everything is? You can also take it later, from the start page.",
          )}
        </p>
        <div className="tour-answers">
          <button className="primary" onClick={accept}>
            {t("Show me around")}
          </button>
          <button onClick={decline}>{t("No, thanks")}</button>
        </div>
      </div>
    </aside>
  );
}
