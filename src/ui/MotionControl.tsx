import { useId, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { motionSpeeds, type MotionSpeed } from "../motionSpeed";
import { isReversed } from "./direction";
import { easing, motionTime, reducedMotion } from "./motion";
import "./motionControl.css";
import { msg, t } from "../i18n/translate";

const names: Record<MotionSpeed, string> = {
  "Very slow": msg("Very slow"),
  Slow: msg("Slow"),
  Normal: msg("Normal"),
  Fast: msg("Fast"),
  Instant: msg("Instant"),
};

function watchReducedMotion(changed: () => void) {
  reducedMotion.addEventListener("change", changed);
  return () => reducedMotion.removeEventListener("change", changed);
}

// How long the sample switch stays on, in milliseconds.
const onTime = 600;

// Turns the sample switch on and off again at the current speed.
function flip(track: HTMLElement) {
  const moving = motionTime();
  const duration = 2 * moving + onTime;
  const there = moving / duration;
  const frames = (
    name: "translate" | "backgroundColor",
    off: string,
    on: string,
  ) => [
    { [name]: off, easing },
    { [name]: on, offset: there },
    { [name]: on, offset: 1 - there, easing },
    { [name]: off },
  ];
  const knob = track.firstElementChild!;
  for (const animation of track.getAnimations({ subtree: true }))
    animation.cancel();
  track.animate(
    frames("backgroundColor", "var(--line)", "var(--solid)"),
    duration,
  );
  // The knob moves by its own width.
  knob.animate(
    frames("translate", "0", isReversed(track) ? "-100%" : "100%"),
    duration,
  );
  knob.animate(
    frames("backgroundColor", "var(--soft)", "var(--on-solid)"),
    duration,
  );
}

export function MotionControl({
  speed,
  change,
}: {
  speed: MotionSpeed;
  change: (speed: MotionSpeed) => void;
}) {
  const id = useId();
  const reduced = useSyncExternalStore(
    watchReducedMotion,
    () => reducedMotion.matches,
  );
  const sample = useRef<HTMLElement>(null);
  const shownSpeed = useRef(speed);
  useLayoutEffect(() => {
    if (shownSpeed.current === speed) return;
    shownSpeed.current = speed;
    flip(sample.current!);
  }, [speed]);
  const shown = reduced ? "Instant" : speed;
  return (
    <div className="pref motion-control">
      <span>
        <label htmlFor={id}>{t("Animation speed")}</label>
        <small id={id + "-detail"}>
          {reduced
            ? t("Your system asks for reduced motion, so nothing moves.")
            : t("For everything that opens, closes or moves.")}
        </small>
      </span>
      <div>
        <input
          id={id}
          type="range"
          min={0}
          max={motionSpeeds.length - 1}
          value={motionSpeeds.indexOf(shown)}
          disabled={reduced}
          aria-valuetext={t(names[shown])}
          aria-describedby={id + "-detail"}
          onChange={(e) => change(motionSpeeds[+e.target.value])}
        />
        <div aria-hidden="true">
          <output htmlFor={id}>{t(names[shown])}</output>
          <i ref={sample} className="motion-sample">
            <i />
          </i>
        </div>
      </div>
    </div>
  );
}
