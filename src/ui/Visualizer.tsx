import { useContext, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
} from "lucide-react";
import type { Playback, Snapshot } from "../runtime/recording";
import { viewOf } from "./childWindow";
import { IconButton, TextOnly } from "./common";
import "./visualizer.css";

export function Visualizer({
  view,
  index,
  setIndex,
}: {
  view: Playback;
  index: number;
  setIndex: (i: number) => void;
}) {
  const textOnly = useContext(TextOnly);
  const [playing, play] = useState(false);
  const [depth, inspect] = useState(0);
  const [delay, speed] = useState(850);
  const section = useRef<HTMLElement>(null);
  const last = view.steps.length - 1;
  const step = view.steps[index];
  const stack: Snapshot[] = [];
  for (let frame: Snapshot | undefined = step; frame; frame = frame.caller)
    stack.push(frame);
  const selected = stack[depth] ?? step;
  function seek(i: number) {
    play(false);
    inspect(0);
    setIndex(i);
  }
  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      play(false);
      return;
    }
    // Browsers slow down the timers of a window that is covered.
    const shownIn = viewOf(section.current!);
    const timer = shownIn.setTimeout(() => setIndex(index + 1), delay);
    return () => shownIn.clearTimeout(timer);
  }, [playing, index, delay, last, setIndex]);

  return (
    <section
      ref={section}
      className="visualizer"
      aria-label="Execution playback"
    >
      <div className="viz-controls">
        <IconButton
          label="First step"
          disabled={!index}
          onClick={() => seek(0)}
        >
          <SkipBack />
        </IconButton>
        <IconButton
          label="Previous step"
          disabled={!index}
          onClick={() => seek(index - 1)}
        >
          <StepBack />
        </IconButton>
        <IconButton
          label={playing ? "Pause playback" : "Play execution"}
          className="mint"
          onClick={() => {
            inspect(0);
            if (!playing && index === last) setIndex(0);
            play(!playing);
          }}
        >
          {playing ? <Pause /> : <Play fill="currentColor" />}
        </IconButton>
        <IconButton
          label="Next step"
          disabled={index === last}
          onClick={() => seek(index + 1)}
        >
          <StepForward />
        </IconButton>
        <IconButton
          label="Last step"
          disabled={index === last}
          onClick={() => seek(last)}
        >
          <SkipForward />
        </IconButton>
        <input
          type="range"
          min={1}
          max={last + 1}
          value={index + 1}
          aria-label="Execution step"
          onChange={(e) => seek(+e.target.value - 1)}
        />
        <span>
          {index + 1} / {last + 1}
        </span>
        <select
          aria-label="Playback speed"
          value={delay}
          onChange={(e) => speed(+e.target.value)}
        >
          <option value="1700">0.5×</option>
          <option value="850">1×</option>
          <option value="425">2×</option>
          <option value="106">8×</option>
        </select>
      </div>
      <div className="viz-scroll">
        <div className="viz-line">
          <span>
            {view.file.name}
            {step.cell >= 0 && " · Cell " + (step.cell + 1)}
            {step.line && " · L" + step.line}
          </span>
          <b>{step.kind}</b>
          <code>{step.snippet}</code>
          {step.result !== undefined && (
            <code className="viz-result">→ {step.result}</code>
          )}
          {view.truncated && (
            <strong>Recording limit reached · first {last + 1} steps</strong>
          )}
        </div>
        <div className="viz-columns">
          <div>
            <h4>Call stack · {stack.length}</h4>
            <div className="viz-stack">
              {stack
                .slice(0, 12)
                .reverse()
                .map((frame, i, shown) => {
                  const d = shown.length - 1 - i;
                  return (
                    <span key={d}>
                      {i ? (
                        textOnly ? (
                          "calls"
                        ) : (
                          <ChevronRight />
                        )
                      ) : stack.length > shown.length ? (
                        "… "
                      ) : null}
                      <button
                        aria-pressed={depth === d}
                        title={"Inspect call " + (stack.length - d)}
                        onClick={() => {
                          play(false);
                          inspect(d);
                        }}
                      >
                        <small>{stack.length - d}</small>
                        {frame.fn}()
                      </button>
                    </span>
                  );
                })}
            </div>
          </div>
          <div>
            <h4>
              {depth || step.kind === "Return"
                ? "Last observed values"
                : "Variables"}{" "}
              · {selected.fn}()
            </h4>
            <div className="viz-vars">
              {!selected.values.size && (
                <span>No tracked values at this step</span>
              )}
              {[...selected.values].map(([id, items]) => {
                const v = view.variables[id];
                if (!v) return null;
                const old = selected.previous?.get(id);
                return (
                  <div key={id} className="viz-var">
                    <b>{v.name}</b>
                    {items.map((item, j) => {
                      const changed = old?.[j] !== item;
                      return (
                        <span key={j} className={changed ? "changed" : ""}>
                          {v.array && <small>[{j}]</small>}
                          {changed && old?.[j] != null && (
                            <>
                              <s>{old[j]}</s>
                              {textOnly ? "to" : <ArrowRight />}
                            </>
                          )}
                          {item}
                        </span>
                      );
                    })}
                    {v.array && items.length === 12 && <small>First 12</small>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
