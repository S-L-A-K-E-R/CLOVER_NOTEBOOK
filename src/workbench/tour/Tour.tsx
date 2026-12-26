import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, GraduationCap, X } from "lucide-react";
import type { Panel } from "../../runtime/useRunner";
import type { TutorialKind } from "../../tutorial/tutorial";
import { IconButton } from "../../ui/common";
import { arrowDirection } from "../../ui/direction";
import type { Side } from "../../ui/Sidebar";
import { t } from "../../i18n/translate";
import type { Box } from "./place";
import { tourSteps } from "./steps";
import { useSpotlight } from "./useSpotlight";
import "../tutorial.css";
import "./tour.css";

/**
 * Shows where everything is, one part after the other. The rest of the window
 * is dimmed and waits, so nothing changes by accident. The panels that a stop
 * opens are as they were once the tour ends.
 */
export function Tour({
  narrow,
  side,
  showSide,
  panel,
  showPanel,
  openTutorial,
  close,
}: {
  // Panels would cover the page there, so only their buttons are shown.
  narrow: boolean;
  side: Side | null;
  showSide: (side: Side | null) => void;
  panel: Panel | null;
  showPanel: (panel: Panel | null) => void;
  openTutorial: (kind: TutorialKind) => void;
  close: () => void;
}) {
  const [index, setIndex] = useState(0);
  const step = tourSteps[index];
  const last = index === tourSteps.length - 1;
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const opened = dialog.current!;
    opened.showModal();
    next.current!.focus();
    // Closed while it is still there, so that the browser restores the focus.
    return () => opened.close();
  }, []);

  const [before] = useState({ side, panel });
  useLayoutEffect(() => {
    showSide(narrow ? null : (step.side ?? before.side));
    showPanel(narrow ? before.panel : (step.panel ?? before.panel));
  }, [step, narrow]);
  useEffect(
    () => () => {
      showSide(before.side);
      showPanel(before.panel);
    },
    [],
  );

  const spotlight = useSpotlight(step, card);
  const go = (to: number) =>
    setIndex(Math.max(0, Math.min(to, tourSteps.length - 1)));
  return (
    <dialog
      ref={dialog}
      className="tour"
      aria-labelledby="tour-title"
      aria-describedby="tour-text"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        const arrow = arrowDirection(e.key);
        if (arrow) go(index + (arrow === "forward" ? 1 : -1));
      }}
    >
      <svg className="tour-shade" aria-hidden="true">
        <mask id="tour-holes">
          <rect width="100%" height="100%" fill="white" />
          {spotlight?.boxes.map((box, i) => (
            <rect key={i} className="tour-hole" style={place(box)} />
          ))}
        </mask>
        <rect
          className="tour-dark"
          width="100%"
          height="100%"
          mask="url(#tour-holes)"
        />
        {spotlight?.boxes.map((box, i) => (
          <rect key={i} className="tour-ring" style={place(box)} />
        ))}
      </svg>
      <section
        ref={card}
        className="tour-card"
        style={
          spotlight
            ? { left: spotlight.left, top: spotlight.top }
            : // Hidden in another way, it could not take the focus.
              { opacity: 0 }
        }
      >
        <header>
          <small>
            {t("{step} of {count}", {
              step: index + 1,
              count: tourSteps.length,
            })}
          </small>
          <IconButton
            label={t("End the tour")}
            textLabel={t("Close")}
            onClick={close}
          >
            <X />
          </IconButton>
        </header>
        <div aria-live="polite">
          <h2 id="tour-title">{t(step.title)}</h2>
          <p id="tour-text">{step.text()}</p>
        </div>
        {last && (
          <div className="tour-tutorials tutorial">
            <button onClick={() => openTutorial("program")}>
              <GraduationCap />
              <span>{t("Source file tutorial")}</span>
            </button>
            <button onClick={() => openTutorial("notebook")}>
              <GraduationCap />
              <span>{t("Notebook tutorial")}</span>
            </button>
          </div>
        )}
        <progress value={index + 1} max={tourSteps.length} aria-hidden="true" />
        <footer>
          {index > 0 && (
            <button
              onClick={() => {
                // The first stop has no Back button to keep the focus.
                if (index === 1) next.current!.focus();
                go(index - 1);
              }}
            >
              <ArrowLeft />
              {t("Back")}
            </button>
          )}
          <button
            ref={next}
            className="primary"
            onClick={() => (last ? close() : go(index + 1))}
          >
            {last ? t("Start coding") : t("Next")}
            {!last && <ArrowRight />}
          </button>
        </footer>
      </section>
    </dialog>
  );
}

const place = ({ left, top, width, height }: Box) => ({
  x: left,
  y: top,
  width,
  height,
});
