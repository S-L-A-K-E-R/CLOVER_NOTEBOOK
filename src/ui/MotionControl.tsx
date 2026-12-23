import { useId, useState, useSyncExternalStore } from "react";
import { motionSpeeds, type MotionSpeed } from "../motionSpeed";
import { reducedMotion } from "./motion";
import "./motionControl.css";

function watchReducedMotion(changed: () => void) {
  reducedMotion.addEventListener("change", changed);
  return () => reducedMotion.removeEventListener("change", changed);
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
  // The dot crosses to the other side after every change, to show the speed.
  const [crossed, setCrossed] = useState(false);
  const shown = reduced ? "Instant" : speed;
  return (
    <div className="pref motion-control">
      <span>
        <label htmlFor={id}>Animation speed</label>
        <small id={id + "-detail"}>
          {reduced
            ? "Your system asks for reduced motion, so nothing moves."
            : "For everything that opens, closes or moves."}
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
          aria-valuetext={shown}
          aria-describedby={id + "-detail"}
          onChange={(e) => {
            change(motionSpeeds[+e.target.value]);
            setCrossed(!crossed);
          }}
        />
        <div aria-hidden="true">
          <output htmlFor={id}>{shown}</output>
          <i className={crossed ? "crossed" : ""} />
        </div>
      </div>
    </div>
  );
}
